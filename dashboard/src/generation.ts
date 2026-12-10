export const animationStyles = [
  ["cartoon-3d-short", "Cartoon 3D story"],
  ["stick-figure", "Stick figure explainer"],
  ["zach-d-films", "3D cartoon explainer"],
  ["zach-3d-films", "3D cartoon explainer (alternate name)"],
  ["breakdown", "Exploded view"],
  ["dan-koe", "Branching line art"],
  ["graph", "Animated graph"],
  ["kurzgesagt", "Flat-vector space"],
  ["low-poly", "Retro low-poly"],
  ["map-route", "3D map route"],
  ["minecraft", "Voxel build"],
  ["minimalistic-graphics", "Minimal line art"],
  ["stream-clips", "Clips from an existing video"],
] as const;
export const additionalHelpers = [
  ["ig-human", "Polish wording"], ["ig-viral", "Research examples"],
  ["ig-audit", "Review existing analytics"], ["ig-plan", "Plan content"],
  ["ig-repurpose", "Repurpose source material"], ["ig-carousel", "Plan a carousel"],
  ["ig-story", "Plan Stories"], ["ig-profile", "Review profile"],
  ["ig-comment", "Draft comments"], ["ig-reply", "Draft replies"], ["ig-dm", "Draft a message"],
] as const;
export const writingOptions = [
  ["both", "Hooks and social caption"],
  ["hook", "Hooks and script"],
  ["caption", "Social caption"],
  ["none", "Animation only"],
] as const;
export const voiceOptions = [
  ["kokoro", "Kokoro (pirate short)"],
  ["default", "Animation skill default"],
  ["none", "No narration"],
] as const;
export const hookOptions = [
  ["integrated", "Opening hook within the video (no repeat)"],
  ["teaser", "Separate teaser, then full video"],
] as const;

export type GenerationOptions = { style: string; insert: string; writing: string; helper: string; voice: string; hook: string; captions: boolean; resolution: string };
export function buildGenerationPrompt(project: { slug: string; title: string; notes: string }, options: GenerationOptions) {
  const skills = [options.style];
  if (options.insert && options.insert !== options.style) skills.push(options.insert);
  if (options.writing === "both" || options.writing === "hook") skills.push("ig-reel");
  if (options.writing === "both" || options.writing === "caption") skills.push("ig-caption");
  if (options.helper && !skills.includes(options.helper)) skills.push(options.helper);
  const voice = options.voice === "kokoro" ? "Use Kokoro am_michael at speed 1.12, like the pirate short." : options.voice === "none" ? "Do not add narration." : "Use the selected animation skill's default narration if appropriate.";
  return [
    `Use these skills: ${skills.join(", ")}. Read their instructions and generate a vertical video for the project in projects.json with slug ${JSON.stringify(project.slug)} and title ${JSON.stringify(project.title)}.`,
    project.notes.trim() ? `Project notes (creative brief): ${JSON.stringify(project.notes.trim())}.` : "Use the existing project notes as the creative brief.",
    options.insert && options.insert !== options.style ? `Use ${options.style} for the main visual style and ${options.insert} as a scene or insert, then combine them into one coherent video.` : `Use ${options.style} for the visuals.`,
    options.writing === "both" || options.writing === "hook" ? "Use ig-reel to develop an accurate hook and script; treat scores as suggestions, not evidence." : "",
    options.writing === "both" || options.writing === "caption" ? "Use ig-caption to prepare the post caption and hashtags." : "",
    options.helper ? `Use ${options.helper} where it fits; ask for required source material or analytics if unavailable, and do not invent data.` : "",
    options.hook === "teaser" ? "Begin with a separate teaser hook, then start the complete video from its beginning; repetition of the opening is intentional in this mode." : "Start with the hook as the opening of the story itself, then continue forward. Do not prepend a separate teaser or replay the opening.",
    voice,
    options.captions ? "Include readable animated on-screen captions; synchronize them to narration when present." : "Do not add on-screen captions unless essential to the visual.",
    `Target ${options.resolution} vertical output. Include suitable audio if requested, inspect representative stills, and verify the final MP4 and any audio.`,
    "Save outputs under out/<project-slug>/, retain dry narration and mix in the dashboard audio locations when generated, and update the existing project's title, hook, caption and hashtags in projects.json when those are created. Preserve other projects and existing user changes.",
  ].filter(Boolean).join("\n\n");
}

export function buildSocialPrompt(project: { slug: string; title: string; notes: string; script: string; hook: string; caption: string; hashtags: string }) {
  return [
    "Use the ig-caption skill to draft a fresh social caption and relevant hashtags for this existing video. Use the project details and script below as the factual source; do not invent facts or claims.",
    `Project: ${JSON.stringify({slug: project.slug, title: project.title, notes: project.notes, script: project.script.slice(0, 18000), existingHook: project.hook, currentCaption: project.caption, currentHashtags: project.hashtags})}`,
    "Return only a JSON object with exactly two string fields: caption and hashtags. Put the hashtags in one space-separated string. Do not change any files, the title, hook, video, or other project data. The user will review and save the suggested text in the dashboard.",
  ].join("\n\n");
}
