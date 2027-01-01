import { faBoxOpen, faFileImport, faSparkles, faNoteSticky, faPenRuler } from "@awesome.me/kit-ab2f5093a4/icons/classic/solid";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { DiagramPicture } from "@/components/DiagramPicture";
import { demo } from "@/lib/demo";
import { CODE_ICON, KIND_TOOLS, RELATION_TOOLS } from "@/lib/tools";
import { CodeSample } from "./CodeSample";
import { PricingCards } from "./BillingPanel";
import { Header } from "./Header";
import { LinkButton } from "./LinkButton";
import { Page } from "./Page";

const features = [
    { icon: faPenRuler, title: "Visual modeling", text: "Build classes, relationships and packages on an interactive canvas." },
    { icon: faFileImport, title: "Import source code", text: "Turn your source files into a model you can explore and edit." },
    { icon: CODE_ICON, title: "Code generation", text: "Take design decisions back into your editor in 12 languages." },
    { icon: faBoxOpen, title: "Structure complex systems", text: "Organize classes into hosts, packages and reusable groups." },
    { icon: faNoteSticky, title: "Make decisions visible", text: "Capture notes, tags and errors alongside your model." },
    { icon: faSparkles, title: "Build with AI", text: "Describe a system, review proposed changes and pick up a private chat on another device." },
];

export function Home() {
    return (
        <Page>
            <Header tabs={[["Features", "#features"], ["Code generation", "#code"], ["Gallery", "/gallery"], ["Pricing", "#pricing"], ["Workspace", "/dashboard"]]} />
            <main>
                <section className="landing-hero">
                    <div className="hero-copy">
                        <p className="hero-eyebrow"><span /> The UML workspace for developers</p>
                        <h1>Design software.<br /><span>See the whole system.</span></h1>
                        <p>Describe your system to the AI assistant or import existing code. Review the diagram, refine relationships on the canvas and generate code in 12 languages.</p>
                        <div className="hero-actions"><LinkButton href="/dashboard?new&amp;assistant"><FontAwesomeIcon icon={faSparkles}/> Build with AI</LinkButton><LinkButton href="/dashboard?new" outline>New project</LinkButton><LinkButton href="/gallery" outline>Explore gallery</LinkButton></div>
                        <p className="hero-detail">Private projects by default · Review every AI edit</p>
                    </div>
                    <div className="hero-preview">
                        <div className="preview-top"><span className="preview-dots"><i /><i /><i /></span><span>Order system / Class diagram</span><span className="preview-live">Sample project</span></div>
                        <div className="preview-body">
                            <aside aria-hidden="true"><strong>Model</strong>{KIND_TOOLS.slice(0,5).map(t => <span key={t.label}><FontAwesomeIcon icon={t.icon} style={{ color:t.color }} /> {t.label}</span>)}<strong>Relationships</strong>{RELATION_TOOLS.slice(0,3).map(t => <span key={t.label}><FontAwesomeIcon icon={t.icon} style={{ color:t.color }} /> {t.label}</span>)}</aside>
                            <div className="diagram-grid preview-canvas"><DiagramPicture diagram={demo} className="w-full h-auto max-h-[430px]" /></div>
                        </div>
                        <div className="preview-bottom"><span>Class diagram</span><span>Interactive canvas · UML Pro</span></div>
                    </div>
                </section>
                <section id="features" className="site-section">
                    <div className="section-heading"><div><h2>Everything from idea to implementation.</h2><p>One workspace for the structure, behavior and code of your system.</p></div></div>
                    <div className="feature-grid">{features.map(f => <article key={f.title} className="feature-card"><span className="feature-icon"><FontAwesomeIcon icon={f.icon}/></span><h3>{f.title}</h3><p>{f.text}</p></article>)}</div>
                </section>
                <section id="code" className="site-section code-section">
                    <div className="code-copy"><h2>From diagram to source.</h2><p>Switch between languages to see the same class in code. Use the editor to generate implementation scaffolding from your own models.</p></div>
                    <div className="code-preview"><CodeSample /></div>
                </section>
                <section id="pricing" className="site-section public-plans"><div className="section-heading"><div><h2>Choose your plan</h2><p>Every plan includes the UML workspace. Choose how much AI credit you need each month.</p></div></div><PricingCards /></section>
                <section className="site-section"><div className="landing-cta"><div><h2>Start your next diagram.</h2><p>Sign in to create your own workspace.</p></div><LinkButton href="/signup">Create account →</LinkButton></div></section>
            </main>
        </Page>
    );
}
