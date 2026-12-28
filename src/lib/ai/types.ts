export type AIProviderName = "gemini" | "openai" | "anthropic" | "pollinations" | "hakim" | "manus";
export type TextGenerationInput={prompt:string;system?:string;temperature?:number};
export type TextGenerationResult={text:string;provider:string;model?:string};
export interface TextAIProvider { generate(input:TextGenerationInput):Promise<TextGenerationResult> }
export type ProviderStatus={name:AIProviderName;configured:boolean;capability:string;model:string;envKey:string};
