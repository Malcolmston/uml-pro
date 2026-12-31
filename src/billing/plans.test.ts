import {expect,test} from "bun:test";
import {allowance,freePeriod,isPlan,PLANS} from "./plans";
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
