import {expect,test} from "bun:test";
import {allowance,freePeriod,isPlan,PLANS,changeQuote,CENT,MICROS} from "./plans";
import {estimateHold,parseModels} from "./models";
test("all six plans have exact USD credit amounts",()=>{
    expect(PLANS.map(allowance)).toEqual([1,20,100,200,500,1000].map(v=>v*1_000_000));
    expect(isPlan(99)).toBe(false);expect(isPlan("100")).toBe(false);
    expect(freePeriod(new Date("2026-12-31T23:59:59Z")).end).toBe("2027-01-01T00:00:00.000Z");
});
test("only priced tool-capable language models are available",()=>{
    const model={id:"test/model",type:"language",tags:["tool-use"],pricing:{input:"0.0000001",output:"0.000001"}};
    const models=parseModels([model,{...model,id:"image",type:"image"},{...model,id:"no-tools",tags:[]},{...model,id:"bad-price",pricing:{input:"NaN",output:1}}]);
    expect(models.map(m=>m.id)).toEqual(["test/model"]);
    expect(estimateHold(models[0]!,1000)).toBeGreaterThan(1);
});

const renewal="2027-02-28T14:15:00.000Z";
test("upgrades deduct unspent paid credits, independent of time left",()=>{
    const q=changeQuote(20,100,renewal,null,1265*CENT+123);
    expect(q.credit).toBe(1265*CENT);
    expect(q.due).toBe(8735*CENT);
    expect(q.carry).toBe(123);
    expect(changeQuote(20,100,renewal,null,0).due).toBe(100*MICROS);
    expect(()=>changeQuote(0,100,renewal,null,MICROS)).toThrow();
    for(const invalid of [NaN,Infinity,-1,1.5])expect(()=>changeQuote(20,100,renewal,null,invalid)).toThrow();
});
test("downgrades defer billing and keep the balance, including partial cents",()=>{
    const down=changeQuote(100,20,renewal,null,35*MICROS+450);
    expect(down.credit).toBe(0);
    expect(down.due).toBe(0);
    expect(allowance(down.target)+down.carry).toBe(55*MICROS+450);
    expect(changeQuote(100,100,renewal,20,down.carry).due).toBe(0);
});
test("excess rollover and subminimum charges never destroy remaining value",()=>{
    for(const balance of [99*MICROS+51*CENT,100*MICROS,125*MICROS+3]){
        const q=changeQuote(20,100,renewal,null,balance);
        expect(q.due===0||q.due>=50*CENT).toBe(true);
        expect(q.credit+q.carry).toBe(balance);
        expect(q.due+q.credit).toBe(allowance(q.target));
    }
});
test("returning to Free on the last day gets a full month of carryover",()=>{
    const end=new Date("2027-01-31T14:15:00Z");
    expect(freePeriod(end,end).end).toBe(renewal);
    expect(freePeriod(new Date("2027-02-28T14:14:59Z"),end).key).toBe(freePeriod(end,end).key);
    expect(freePeriod(new Date(renewal),end).key).not.toBe(freePeriod(end,end).key);
});
