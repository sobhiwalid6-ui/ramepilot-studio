import type { ProviderStatus } from "./types";
export function getProviderStatus():ProviderStatus[]{return [
{name:"openai",configured:!!process.env.OPENAI_API_KEY,capability:"النصوص والتخطيط"},
{name:"anthropic",configured:!!process.env.ANTHROPIC_API_KEY,capability:"تحليل وكتابة النصوص"},
{name:"elevenlabs",configured:!!process.env.ELEVENLABS_API_KEY,capability:"الصوت والتعليق"},
{name:"image",configured:!!process.env.IMAGE_PROVIDER_API_KEY,capability:"توليد الصور"},
{name:"video",configured:!!process.env.VIDEO_PROVIDER_API_KEY,capability:"توليد الفيديو"}]}