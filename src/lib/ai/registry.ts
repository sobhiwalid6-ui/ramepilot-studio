import type { ProviderStatus } from "./types";

export function getProviderStatus():ProviderStatus[]{
  return [
    {name:"gemini",configured:!!process.env.GEMINI_API_KEY,capability:"كتابة القصص والسكريبتات",model:"gemini-3.5-flash-lite",envKey:"GEMINI_API_KEY"},
    {name:"openai",configured:!!process.env.OPENAI_API_KEY,capability:"مزود بديل للنصوص",model:process.env.OPENAI_MODEL||"gpt-4.1-mini",envKey:"OPENAI_API_KEY"},
    {name:"anthropic",configured:!!process.env.ANTHROPIC_API_KEY,capability:"مزود بديل للتحليل والكتابة",model:process.env.ANTHROPIC_MODEL||"غير محدد",envKey:"ANTHROPIC_API_KEY"},
    {name:"pollinations",configured:!!process.env.POLLINATIONS_API_KEY,capability:"توليد الصور",model:process.env.POLLINATIONS_IMAGE_MODEL||"flux",envKey:"POLLINATIONS_API_KEY"},
    {name:"hakim",configured:!!process.env.HAKIM_API_KEY,capability:"تحويل النص إلى صوت",model:process.env.HAKIM_TTS_MODEL||"hakim-fast-v1",envKey:"HAKIM_API_KEY"},
    {name:"manus",configured:!!process.env.MANUS_API_KEY,capability:"تحويل النص إلى صوت عبر وكيل Manus",model:"manus-agent-v2",envKey:"MANUS_API_KEY"}
  ];
}
