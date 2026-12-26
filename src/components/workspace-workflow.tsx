"use client";

import {
  AudioLines,
  BookOpen,
  BrainCircuit,
  Clapperboard,
  Gauge,
  Image,
  Images,
  Mic2,
  Users,
  type LucideIcon,
} from "lucide-react";

type WorkspaceWorkflowProps = {
  activeTab: string;
  scriptsCount: number;
  scenesCount: number;
  charactersCount: number;
  onSelect: (tab: string) => void;
};

type WorkflowTab = {
  label: string;
  value: string;
  icon: LucideIcon;
};

type WorkflowStage = {
  title: string;
  description: string;
  icon: LucideIcon;
  meta: (props: WorkspaceWorkflowProps) => string;
  tabs: WorkflowTab[];
};

const stages: WorkflowStage[] = [
  {
    title: "القصة والكتابة",
    description: "من الفكرة إلى النص",
    icon: BrainCircuit,
    meta: (props) => props.scriptsCount ? `${props.scriptsCount} سكريبت` : "بداية المشروع",
    tabs: [
      { label: "العقل المركزي", value: "العقل المركزي", icon: BrainCircuit },
      { label: "مكتبة السكريبتات", value: "السكريبت", icon: BookOpen },
    ],
  },
  {
    title: "بناء القصة",
    description: "الشخصيات والمشاهد",
    icon: Users,
    meta: (props) => `${props.scenesCount} مشاهد · ${props.charactersCount} شخصيات`,
    tabs: [
      { label: "المشاهد", value: "المشاهد", icon: Clapperboard },
      { label: "الشخصيات", value: "الشخصيات", icon: Users },
    ],
  },
  {
    title: "الهوية البصرية",
    description: "ثبات الشكل والصور",
    icon: Image,
    meta: () => "المراجع ومكتبة الصور",
    tabs: [
      { label: "استوديو الصور", value: "استوديو الصور", icon: Image },
      { label: "مكتبة الوسائط", value: "مكتبة الوسائط", icon: Images },
    ],
  },
  {
    title: "التسجيل الصوتي",
    description: "الراوي وأصوات الشخصيات",
    icon: AudioLines,
    meta: () => "إعداد الصوت وتسجيل الفقرات",
    tabs: [{ label: "استوديو الصوت", value: "استوديو الصوت", icon: Mic2 }],
  },
  {
    title: "الإنتاج والإخراج",
    description: "المعاينة والتصدير",
    icon: Clapperboard,
    meta: () => "مركز الإنتاج",
    tabs: [{ label: "مركز الإنتاج", value: "مركز الإنتاج", icon: Clapperboard }],
  },
];

export default function WorkspaceWorkflow(props: WorkspaceWorkflowProps) {
  return (
    <div className="fp-workflow-wrap">
      <nav className="fp-workflow" aria-label="مراحل إنتاج القصة">
        {stages.map((stage) => {
          const active = stage.tabs.some((item) => item.value === props.activeTab);
          const StageIcon = stage.icon;
          return (
            <section
              className={`fp-workflow-stage${active ? " is-active" : ""}`}
              key={stage.title}
              aria-current={active ? "step" : undefined}
            >
              <div className="fp-workflow-stage-head">
                <div className="fp-workflow-stage-heading">
                  <span className="fp-workflow-stage-symbol" aria-hidden="true">
                    <StageIcon size={19} strokeWidth={1.8} />
                  </span>
                  <div className="fp-workflow-stage-copy">
                    <h2 className="fp-workflow-stage-title">{stage.title}</h2>
                    <p className="fp-workflow-stage-description">{stage.description}</p>
                  </div>
                </div>
                <span className="fp-workflow-stage-meta">{stage.meta(props)}</span>
              </div>
              <div className="fp-workflow-stage-actions">
                {stage.tabs.map((item) => {
                  const TabIcon = item.icon;
                  const selected = props.activeTab === item.value;
                  return (
                    <button
                      className={`fp-workflow-link${selected ? " active" : ""}`}
                      type="button"
                      key={item.value}
                      aria-pressed={selected}
                      onClick={() => props.onSelect(item.value)}
                    >
                      <TabIcon className="fp-workflow-link-icon" size={16} strokeWidth={1.8} aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </nav>
      <div className="fp-workflow-utility">
        <span>أدوات المشروع</span>
        <button
          type="button"
          className={`fp-workflow-utility-link${props.activeTab === "استهلاك API" ? " active" : ""}`}
          aria-pressed={props.activeTab === "استهلاك API"}
          onClick={() => props.onSelect("استهلاك API")}
        >
          <Gauge size={16} strokeWidth={1.8} aria-hidden="true" />
          <span>استهلاك الذكاء الاصطناعي</span>
        </button>
      </div>
    </div>
  );
}
