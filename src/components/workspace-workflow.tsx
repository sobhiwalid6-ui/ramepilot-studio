"use client";

type WorkspaceWorkflowProps = {
  activeTab: string;
  scriptsCount: number;
  scenesCount: number;
  charactersCount: number;
  onSelect: (tab: string) => void;
};

const stages = [
  {
    title: "القصة والكتابة",
    description: "من الفكرة إلى النص",
    meta: (props: WorkspaceWorkflowProps) =>
      props.scriptsCount ? `${props.scriptsCount} سكريبت` : "بداية المشروع",
    tabs: [
      { label: "العقل المركزي", value: "العقل المركزي" },
      { label: "مكتبة السكريبتات", value: "السكريبت" },
    ],
  },
  {
    title: "بناء القصة",
    description: "الشخصيات والمشاهد",
    meta: (props: WorkspaceWorkflowProps) =>
      `${props.scenesCount} مشاهد · ${props.charactersCount} شخصيات`,
    tabs: [
      { label: "المشاهد", value: "المشاهد" },
      { label: "الشخصيات", value: "الشخصيات" },
    ],
  },
  {
    title: "الهوية البصرية",
    description: "ثبات الشكل والصور",
    meta: () => "المراجع ومكتبة الصور",
    tabs: [
      { label: "استوديو الصور", value: "استوديو الصور" },
      { label: "مكتبة الوسائط", value: "مكتبة الوسائط" },
    ],
  },
  {
    title: "التسجيل الصوتي",
    description: "الراوي وأصوات الشخصيات",
    meta: () => "إعداد الصوت وتسجيل الفقرات",
    tabs: [{ label: "استوديو الصوت", value: "استوديو الصوت" }],
  },
  {
    title: "الإنتاج والإخراج",
    description: "المعاينة والتصدير",
    meta: () => "مركز الإنتاج",
    tabs: [{ label: "مركز الإنتاج", value: "مركز الإنتاج" }],
  },
] as const;

export default function WorkspaceWorkflow(props: WorkspaceWorkflowProps) {
  return (
    <div className="fp-workflow-wrap">
      <nav className="fp-workflow" aria-label="مراحل إنتاج القصة">
        {stages.map((stage, index) => {
          const active = stage.tabs.some((item) => item.value === props.activeTab);
          return (
            <section
              className={`fp-workflow-stage${active ? " is-active" : ""}`}
              key={stage.title}
              aria-current={active ? "step" : undefined}
            >
              <div className="fp-workflow-stage-head">
                <div>
                  <span className="fp-workflow-index">{String(index + 1).padStart(2, "0")}</span>
                  <h2 className="fp-workflow-stage-title">{stage.title}</h2>
                  <p className="fp-workflow-stage-description">{stage.description}</p>
                </div>
                <span className="fp-workflow-stage-meta">{stage.meta(props)}</span>
              </div>
              <div className="fp-workflow-stage-actions">
                {stage.tabs.map((item) => (
                  <button
                    className={`fp-workflow-link${props.activeTab === item.value ? " active" : ""}`}
                    type="button"
                    key={item.value}
                    aria-pressed={props.activeTab === item.value}
                    onClick={() => props.onSelect(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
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
          استهلاك الذكاء الاصطناعي
        </button>
      </div>
    </div>
  );
}
