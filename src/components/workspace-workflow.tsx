"use client";

import {
  AudioLines, BookOpen, BrainCircuit, Clapperboard, Gauge, Image,
  Images, Mic2, Users, ArrowUpLeft, Sparkles, type LucideIcon,
} from "lucide-react";

type WorkspaceWorkflowProps = {
  activeTab: string;
  scriptsCount: number;
  scenesCount: number;
  charactersCount: number;
  onSelect: (tab: string) => void;
};

type WorkflowTab = { label: string; value: string; icon: LucideIcon };
type WorkflowStage = {
  id: string;
  code: string;
  title: string;
  description: string;
  signal: string;
  icon: LucideIcon;
  meta: (props: WorkspaceWorkflowProps) => string;
  tabs: WorkflowTab[];
};

const stages: WorkflowStage[] = [
  {
    id: "story", code: "01 / CORE", title: "القصة والكتابة",
    description: "من شرارة الفكرة إلى عالم قصصي متكامل",
    signal: "STORY INTELLIGENCE", icon: BrainCircuit,
    meta: (p) => p.scriptsCount ? `${p.scriptsCount} سكريبت` : "بانتظار الإشارة الأولى",
    tabs: [
      { label: "العقل المركزي", value: "العقل المركزي", icon: BrainCircuit },
      { label: "مكتبة السكريبتات", value: "السكريبت", icon: BookOpen },
    ],
  },
  {
    id: "world", code: "02 / WORLD", title: "بناء القصة",
    description: "الشخصيات والمشاهد وروابط العالم",
    signal: "WORLD ARCHITECT", icon: Users,
    meta: (p) => `${p.scenesCount} مشاهد · ${p.charactersCount} شخصيات`,
    tabs: [
      { label: "المشاهد", value: "المشاهد", icon: Clapperboard },
      { label: "الشخصيات", value: "الشخصيات", icon: Users },
    ],
  },
  {
    id: "visual", code: "03 / VISION", title: "الهوية البصرية",
    description: "مرجع بصري ثابت وصناعة الصور",
    signal: "VISUAL SYNTHESIS", icon: Image,
    meta: () => "الصور والمراجع البصرية",
    tabs: [
      { label: "استوديو الصور", value: "استوديو الصور", icon: Image },
      { label: "مكتبة الوسائط", value: "مكتبة الوسائط", icon: Images },
    ],
  },
  {
    id: "audio", code: "04 / VOICE", title: "التسجيل الصوتي",
    description: "هوية الراوي وأداء كل فقرة",
    signal: "AUDIO MATRIX", icon: AudioLines,
    meta: () => "الصوت والأداء",
    tabs: [{ label: "استوديو الصوت", value: "استوديو الصوت", icon: Mic2 }],
  },
  {
    id: "production", code: "05 / OUTPUT", title: "الإنتاج والإخراج",
    description: "تجميع المشاهد والمعاينة والتصدير",
    signal: "CINEMA ENGINE", icon: Clapperboard,
    meta: () => "مركز الإنتاج",
    tabs: [{ label: "مركز الإنتاج", value: "مركز الإنتاج", icon: Clapperboard }],
  },
];

export default function WorkspaceWorkflow(props: WorkspaceWorkflowProps) {
  const activeStage = stages.find((stage) => stage.tabs.some((tab) => tab.value === props.activeTab))?.id ?? "story";

  return (
    <section className="fp-command-deck" aria-label="مركز التحكم في مراحل الإنتاج">
      <div className="fp-command-deck-head">
        <div>
          <div className="fp-command-kicker"><span className="fp-command-live-dot" /> FRAMEPILOT / NEURAL PRODUCTION SYSTEM</div>
          <h2>مركز قيادة الإنتاج</h2>
          <p>اختار وحدة الإنتاج لفتح أدواتها والتحكم في مسار العمل.</p>
        </div>
        <div className="fp-command-status"><Sparkles size={15} /><span>النظام جاهز</span><i /></div>
      </div>

      <div className="fp-command-flow" data-active={activeStage}>
        <div className="fp-command-grid">
          {stages.map((stage, index) => {
            const active = activeStage === stage.id;
            const StageIcon = stage.icon;
            return (
              <article className={`fp-command-module${active ? " is-active" : ""}`} key={stage.id}>
                <button
                  type="button"
                  className="fp-command-module-trigger"
                  aria-pressed={active}
                  aria-current={active ? "step" : undefined}
                  onClick={() => props.onSelect(stage.tabs[0].value)}
                >
                  <span className="fp-command-module-top">
                    <span className="fp-command-code">{stage.code}</span>
                    <span className="fp-command-index">{String(index + 1).padStart(2, "0")}</span>
                  </span>
                  <span className="fp-command-reactor" aria-hidden="true">
                    <span className="fp-reactor-orbit orbit-a" />
                    <span className="fp-reactor-orbit orbit-b" />
                    <span className="fp-reactor-core"><StageIcon size={25} strokeWidth={1.55} /></span>
                  </span>
                  <span className="fp-command-module-title">{stage.title}</span>
                  <span className="fp-command-module-description">{stage.description}</span>
                  <span className="fp-command-module-bottom">
                    <span>{stage.meta(props)}</span>
                    <span className="fp-command-open">{active ? "مفتوحة" : "فتح الوحدة"} <ArrowUpLeft size={14} /></span>
                  </span>
                  <span className="fp-command-signal">{stage.signal}</span>
                </button>
                <div className="fp-command-subnav" aria-label={`أدوات ${stage.title}`}>
                  {stage.tabs.map((item) => {
                    const TabIcon = item.icon;
                    const selected = props.activeTab === item.value;
                    return (
                      <button
                        type="button"
                        className={`fp-command-tool${selected ? " is-selected" : ""}`}
                        key={item.value}
                        aria-pressed={selected}
                        onClick={() => props.onSelect(item.value)}
                      >
                        <TabIcon size={14} strokeWidth={1.7} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
        <div className="fp-command-rail" aria-hidden="true">
          <span /> <i /> <span /> <i /> <span /> <i /> <span /> <i /> <span />
        </div>
      </div>

      <div className="fp-command-footer">
        <div><span className="fp-command-footer-pulse" /> مسار الإنتاج متصل</div>
        <button
          type="button"
          className={`fp-command-utility${props.activeTab === "استهلاك API" ? " is-selected" : ""}`}
          aria-pressed={props.activeTab === "استهلاك API"}
          onClick={() => props.onSelect("استهلاك API")}
        >
          <Gauge size={15} /><span>مراقبة استهلاك الذكاء الاصطناعي</span>
        </button>
      </div>
    </section>
  );
}
