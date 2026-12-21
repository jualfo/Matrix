import type { ComponentType, SVGProps } from "react";
import { AnthropicMark, ClaudeMark, DeepseekColorMark, GeminiColorMark, GrokMark, MetaColorMark, MistralColorMark, OpenaiMark, QwenColorMark, XaiMark } from "./model-picker-marks";

export type Mark = ComponentType<SVGProps<SVGSVGElement> & { title?: string }>;
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
export type Capability = "reasoning" | "vision" | "tools" | "long-context";

export interface PickerProvider {
  id: string;
  name: string;
  /** The provider's own mark, shown for its models that have no mark of their own. */
  mark: Mark;
  /** Brand color for mono marks, when the mark should not follow the text color. */
  color?: string;
}

export interface PickerModel {
  /** The API id, also the value the picker reports. */
  id: string;
  name: string;
  /** A `PickerProvider` id. */
  provider: string;
  /** A short tag after the name, such as Most capable, Fast or Open weights. */
  tag?: string;
  /** A short line under the name in the menu. */
  blurb: string;
  description: string;
  /** Reasoning, vision and tool use. Long context is derived from `context` (1M tokens and up). */
  capabilities: Exclude<Capability, "long-context">[];
  /** Context window in tokens. */
  context: number;
  /** Maximum output in tokens. */
  maxOutput: number;
  /** USD per 1M tokens. */
  price: { input: number; output: number };
  /** ISO date. */
  released: string;
  /** Effort levels the model accepts, lowest first, and the level it starts at. Only reasoning models have one. */
  effort?: { levels: Effort[]; default: Effort };
  /** Seconds to the first token at the default effort (sample value). */
  latency?: number;
  /** The model's own mark, when it differs from the provider mark (Claude for Anthropic, Grok for xAI). */
  mark?: Mark;
  /** Brand color for a mono model mark. */
  color?: string;
}

export const EFFORTS: Effort[] = ["low", "medium", "high", "xhigh", "max"];

export const effortLabel: Record<Effort, string> = { low: "Bajo", medium: "Medio", high: "Alto", xhigh: "Muy alto", max: "Máximo" };

export const sampleProviders: PickerProvider[] = [
  { id: "anthropic", name: "Anthropic", mark: AnthropicMark },
  { id: "openai", name: "OpenAI", mark: OpenaiMark },
  { id: "google", name: "Google", mark: GeminiColorMark },
  { id: "xai", name: "xAI", mark: XaiMark },
  { id: "mistral", name: "Mistral", mark: MistralColorMark },
  { id: "deepseek", name: "DeepSeek", mark: DeepseekColorMark },
  { id: "meta", name: "Meta", mark: MetaColorMark },
  { id: "qwen", name: "Qwen", mark: QwenColorMark },
];

const anthropicEffort = (fallback: Effort) => ({ levels: EFFORTS, default: fallback });
const threeLevels = { levels: ["low", "medium", "high"] as Effort[], default: "medium" as Effort };
const claude = { mark: ClaudeMark, color: "#D97757" };

/**
 * October 2026 lineup. Anthropic prices, context windows and output limits come from Anthropic's API reference.
 * Every other price, limit, id, latency and capability is an illustrative sample value.
 */
export const sampleModels: PickerModel[] = [
  { id: "claude-fable-5-1", name: "Claude Fable 5.1", provider: "anthropic", tag: "Most capable", ...claude, blurb: "Most capable, for the hardest work", description: "The most capable widely released Claude. Thinking is always on, for the hardest research, coding and agent work.", capabilities: ["reasoning", "vision", "tools"], context: 1_000_000, maxOutput: 128_000, price: { input: 10, output: 50 }, released: "2026-09-01", effort: anthropicEffort("high"), latency: 1.3 },
  { id: "claude-opus-5-5", name: "Claude Opus 5.5", provider: "anthropic", tag: "Recommended", ...claude, blurb: "Complex coding, agents and analysis", description: "The default flagship for complex coding, long agent runs and careful analysis. Effort sets how long it thinks.", capabilities: ["reasoning", "vision", "tools"], context: 1_000_000, maxOutput: 128_000, price: { input: 4, output: 20 }, released: "2026-09-22", effort: anthropicEffort("medium"), latency: .95 },
  { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", provider: "anthropic", ...claude, blurb: "Smart and efficient for everyday work", description: "Everyday coding and agents at a lower price, with strong tool use across a full 1M token context.", capabilities: ["reasoning", "vision", "tools"], context: 1_000_000, maxOutput: 128_000, price: { input: 2, output: 10 }, released: "2026-09-28", effort: anthropicEffort("high"), latency: .6 },
  { id: "claude-haiku-5-5", name: "Claude Haiku 5.5", provider: "anthropic", tag: "Fast", ...claude, blurb: "Fastest, for quick answers", description: "The fastest and cheapest Claude, for high volume work, sub-agents and quick replies.", capabilities: ["reasoning", "vision", "tools"], context: 1_000_000, maxOutput: 128_000, price: { input: .1, output: .5 }, released: "2026-10-07", effort: anthropicEffort("medium"), latency: .28 },
  { id: "gpt-6.1-sol", name: "GPT-6.1 Sol", provider: "openai", blurb: "General reasoning across text and images", description: "A general reasoning model for coding, analysis and multimodal work, tuned for long tool loops.", capabilities: ["reasoning", "vision", "tools"], context: 1_000_000, maxOutput: 128_000, price: { input: 5, output: 30 }, released: "2026-09-29", effort: threeLevels, latency: .85 },
  { id: "gpt-6-luna", name: "GPT-6 Luna", provider: "openai", tag: "Fast", blurb: "Small and quick for simple tasks", description: "A small, quick model for classification, extraction and chat that has to feel instant.", capabilities: ["vision", "tools"], context: 400_000, maxOutput: 64_000, price: { input: .4, output: 2 }, released: "2026-09-22", latency: .32 },
  { id: "gemini-4-argon", name: "Gemini 4 Argon", provider: "google", blurb: "Long context, reads whole repositories", description: "A long context reasoning model that reads whole repositories, videos and document sets in one pass.", capabilities: ["reasoning", "vision", "tools"], context: 2_000_000, maxOutput: 64_000, price: { input: 3.5, output: 21 }, released: "2026-09-30", effort: threeLevels, latency: .9 },
  { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", provider: "google", tag: "Fast", blurb: "Fast multimodal for high volume", description: "A fast multimodal model for high volume pipelines, with light thinking when it helps.", capabilities: ["reasoning", "vision", "tools"], context: 1_000_000, maxOutput: 64_000, price: { input: .3, output: 2.5 }, released: "2026-09-02", effort: threeLevels, latency: .3 },
  { id: "grok-4.7", name: "Grok 4.7", provider: "xai", mark: GrokMark, blurb: "Reasoning with live search", description: "A reasoning model with live search tools, for research and fast moving topics.", capabilities: ["reasoning", "vision", "tools"], context: 512_000, maxOutput: 64_000, price: { input: 3, output: 15 }, released: "2026-09-21", effort: threeLevels, latency: .75 },
  { id: "mistral-large-4", name: "Mistral Large 4", provider: "mistral", blurb: "Multilingual generalist", description: "A strong multilingual generalist for European languages, documents and agents.", capabilities: ["vision", "tools"], context: 256_000, maxOutput: 32_000, price: { input: 1.5, output: 6 }, released: "2026-10-06", latency: .5 },
  { id: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", provider: "deepseek", tag: "Open weights", blurb: "Low cost, with open weights", description: "A low cost reasoning model you can also run on your own hardware.", capabilities: ["reasoning", "tools"], context: 256_000, maxOutput: 32_000, price: { input: .14, output: .56 }, released: "2026-09-10", effort: threeLevels, latency: .45 },
  { id: "muse-spark-1.3", name: "Muse Spark 1.3", provider: "meta", blurb: "Everyday chat and images", description: "A multimodal assistant model for chat, images and everyday writing.", capabilities: ["vision", "tools"], context: 1_000_000, maxOutput: 32_000, price: { input: .6, output: 2.4 }, released: "2026-09-02", latency: .48 },
  { id: "qwen3.8-max", name: "Qwen3.8 Max", provider: "qwen", blurb: "Strong at code and math", description: "A large reasoning model with strong code and math, and wide language coverage.", capabilities: ["reasoning", "tools"], context: 1_000_000, maxOutput: 64_000, price: { input: 1.2, output: 6 }, released: "2026-08-02", effort: threeLevels, latency: .8 },
];

/** Models listed at the top of the menu; the rest sit under More models, grouped by provider. */
export const sampleFeatured = ["claude-opus-5-5", "claude-sonnet-5-5", "gpt-6.1-sol", "gemini-4-argon"];

export const effortHint: Record<Effort, string> = { low: "Respuestas más rápidas", medium: "Equilibrio entre rapidez y profundidad", high: "Piensa más", xhigh: "Piensa mucho más", max: "Lo más profundo, lo más lento" };

/** The level a model runs at: the requested one when it accepts it, otherwise the nearest level it does accept. */
export function effortFor(model: PickerModel, requested: Effort | undefined): Effort | undefined {
  if (!model.effort) return undefined;
  const { levels } = model.effort;
  if (!requested) return model.effort.default;
  if (levels.includes(requested)) return requested;
  const rank = EFFORTS.indexOf(requested);
  return levels.reduce((best, level) => Math.abs(EFFORTS.indexOf(level) - rank) < Math.abs(EFFORTS.indexOf(best) - rank) ? level : best, levels[0]!);
}

export function formatTokens(value: number) {
  if (value >= 1_000_000) return `${+(value / 1_000_000).toFixed(1)}M`;
  return `${Math.round(value / 1_000)}K`;
}
