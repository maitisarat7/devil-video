export interface VoicePreset {
  id: string;
  name: string;
  lang: string;
  gender: "Female" | "Male" | "Neutral";
  style: string;
  rate: number;
  pitch_st: number;
}

export type FontWeightId =
  | "regular"
  | "medium"
  | "semibold"
  | "bold"
  | "extrabold"
  | "black"
  | "italic";

export interface FontWeightOption {
  id: FontWeightId;
  label: string;
  cssWeight: number;
  cssStyle: "normal" | "italic";
}

export interface FontCatalogItem {
  family: string;
  category: string;
  bengali: boolean;
}

export interface TransitionOption {
  id: string;
  label: string;
  xfade: string;
  cssClass: string;
}

export interface AnimationOption {
  id: string;
  label: string;
  cssClass: string;
  assTag: string;
}

export const VOICE_CATALOG: VoicePreset[] = [
  { id: "bn_in_aranya", name: "Aranya (Bengali Warm)", lang: "bn-IN", gender: "Female", style: "Warm Narrator", rate: 1.0, pitch_st: 0.5 },
  { id: "bn_in_soumik", name: "Soumik (Bengali Deep)", lang: "bn-IN", gender: "Male", style: "Documentary", rate: 0.95, pitch_st: -2.0 },
  { id: "bn_bd_tanisha", name: "Tanisha (Dhaka Crisp)", lang: "bn-BD", gender: "Female", style: "News & Explainer", rate: 1.04, pitch_st: 1.0 },
  { id: "bn_bd_rafiq", name: "Rafiq (Dhaka Podcast)", lang: "bn-BD", gender: "Male", style: "Conversational", rate: 1.0, pitch_st: -1.0 },
  { id: "bn_in_meghla", name: "Meghla (Bengali Soft)", lang: "bn-IN", gender: "Female", style: "Storytelling", rate: 0.92, pitch_st: 1.5 },
  { id: "bn_in_anirban", name: "Anirban (Bengali Host)", lang: "bn-IN", gender: "Male", style: "YouTube Host", rate: 1.08, pitch_st: 0.0 },
  { id: "bn_bd_farhana", name: "Farhana (Bengali Tutor)", lang: "bn-BD", gender: "Female", style: "Educational", rate: 0.96, pitch_st: 0.0 },
  { id: "bn_in_rudra", name: "Rudra (Bengali Bass)", lang: "bn-IN", gender: "Male", style: "Trailer Bass", rate: 0.88, pitch_st: -4.0 },
  { id: "en_us_aria", name: "Aria (US Studio)", lang: "en-US", gender: "Female", style: "Studio Clear", rate: 1.0, pitch_st: 0.5 },
  { id: "en_us_marcus", name: "Marcus (US Narrator)", lang: "en-US", gender: "Male", style: "Documentary", rate: 0.94, pitch_st: -2.5 },
  { id: "en_us_nova", name: "Nova (US Energetic)", lang: "en-US", gender: "Female", style: "Short-Form", rate: 1.1, pitch_st: 1.2 },
  { id: "en_us_ethan", name: "Ethan (US Podcast)", lang: "en-US", gender: "Male", style: "Conversational", rate: 1.02, pitch_st: -0.5 },
  { id: "en_us_claire", name: "Claire (US Corporate)", lang: "en-US", gender: "Female", style: "Product Demo", rate: 1.0, pitch_st: 0.0 },
  { id: "en_us_titan", name: "Titan (US Epic Trailer)", lang: "en-US", gender: "Male", style: "Dramatic Bass", rate: 0.86, pitch_st: -4.5 },
  { id: "en_us_chloe", name: "Chloe (US Vlog)", lang: "en-US", gender: "Female", style: "Upbeat", rate: 1.06, pitch_st: 1.8 },
  { id: "en_us_derek", name: "Derek (US Tech)", lang: "en-US", gender: "Male", style: "Fast Explainer", rate: 1.08, pitch_st: -0.8 },
  { id: "en_us_iris", name: "Iris (US Calm)", lang: "en-US", gender: "Female", style: "Whisper Soft", rate: 0.85, pitch_st: 0.5 },
  { id: "en_us_julian", name: "Julian (US Broadcast)", lang: "en-US", gender: "Male", style: "Classic Radio", rate: 0.97, pitch_st: -1.8 },
  { id: "en_gb_eleanor", name: "Eleanor (UK Editorial)", lang: "en-GB", gender: "Female", style: "Editorial", rate: 0.98, pitch_st: 0.4 },
  { id: "en_gb_oliver", name: "Oliver (UK Refined)", lang: "en-GB", gender: "Male", style: "Essayist", rate: 0.96, pitch_st: -1.5 },
  { id: "en_gb_amelia", name: "Amelia (UK Presenter)", lang: "en-GB", gender: "Female", style: "Presenter", rate: 1.04, pitch_st: 1.0 },
  { id: "en_gb_sebastian", name: "Sebastian (UK Noir)", lang: "en-GB", gender: "Male", style: "Moody", rate: 0.9, pitch_st: -3.2 },
  { id: "en_gb_freya", name: "Freya (UK Newsroom)", lang: "en-GB", gender: "Female", style: "News Anchor", rate: 1.02, pitch_st: 0.0 },
  { id: "en_in_kavya", name: "Kavya (India Crisp)", lang: "en-IN", gender: "Female", style: "Tutorial", rate: 1.0, pitch_st: 0.5 },
  { id: "en_in_aarav", name: "Aarav (India Host)", lang: "en-IN", gender: "Male", style: "Tech & Finance", rate: 1.03, pitch_st: -1.0 },
  { id: "en_au_ruby", name: "Ruby (AU Friendly)", lang: "en-AU", gender: "Female", style: "Lifestyle", rate: 1.05, pitch_st: 1.0 },
  { id: "en_au_liam", name: "Liam (AU Adventure)", lang: "en-AU", gender: "Male", style: "Outdoors", rate: 1.0, pitch_st: -1.2 },
  { id: "fx_spark", name: "Spark (High Promo)", lang: "en-US", gender: "Neutral", style: "Animated Promo", rate: 1.14, pitch_st: 3.5 },
  { id: "fx_atlas", name: "Atlas (Sub Baritone)", lang: "en-US", gender: "Male", style: "Sub-Bass", rate: 0.88, pitch_st: -5.5 },
  { id: "fx_echo_synth", name: "Cyber Vox (Sci-Fi AI)", lang: "en-US", gender: "Neutral", style: "Futuristic", rate: 1.0, pitch_st: -2.0 },
];

export const FONT_WEIGHT_VARIANTS: FontWeightOption[] = [
  { id: "regular", label: "Regular", cssWeight: 400, cssStyle: "normal" },
  { id: "medium", label: "Medium", cssWeight: 500, cssStyle: "normal" },
  { id: "semibold", label: "SemiBold", cssWeight: 600, cssStyle: "normal" },
  { id: "bold", label: "Bold", cssWeight: 700, cssStyle: "normal" },
  { id: "extrabold", label: "ExtraBold", cssWeight: 800, cssStyle: "normal" },
  { id: "black", label: "Black", cssWeight: 900, cssStyle: "normal" },
  { id: "italic", label: "Italic", cssWeight: 400, cssStyle: "italic" },
];

export const FONT_CATALOG: FontCatalogItem[] = [
  { family: "Nirmala UI", category: "Bengali + System", bengali: true },
  { family: "Noto Sans Bengali", category: "Bengali Sans", bengali: true },
  { family: "Hind Siliguri", category: "Bengali Modern", bengali: true },
  { family: "Baloo Da 2", category: "Bengali Rounded", bengali: true },
  { family: "Anek Bangla", category: "Bengali Display", bengali: true },
  { family: "Tiro Bangla", category: "Bengali Serif", bengali: true },
  { family: "Galada", category: "Bengali Script", bengali: true },
  { family: "Mina", category: "Bengali Geometric", bengali: true },
  { family: "Atma", category: "Bengali Playful", bengali: true },
  { family: "Kalpurush", category: "Bengali Classic", bengali: true },
  { family: "SolaimanLipi", category: "Bengali Editorial", bengali: true },
  { family: "Vrinda", category: "Bengali System", bengali: true },
  { family: "Inter", category: "Sans", bengali: false },
  { family: "Mitr", category: "Rounded Display", bengali: false },
  { family: "Poppins", category: "Geometric Sans", bengali: false },
  { family: "Montserrat", category: "Modern Display", bengali: false },
  { family: "Roboto", category: "UI Sans", bengali: false },
  { family: "Open Sans", category: "Humanist Sans", bengali: false },
  { family: "Lato", category: "Clean Sans", bengali: false },
  { family: "Oswald", category: "Condensed", bengali: false },
  { family: "Bebas Neue", category: "Headline Caps", bengali: false },
  { family: "Anton", category: "Heavy Impact", bengali: false },
  { family: "Playfair Display", category: "Editorial Serif", bengali: false },
  { family: "Merriweather", category: "Readable Serif", bengali: false },
  { family: "Pacifico", category: "Script Display", bengali: false },
  { family: "Space Grotesk", category: "Tech Grotesque", bengali: false },
  { family: "DM Sans", category: "Minimal Sans", bengali: false },
  { family: "Syne", category: "Avant-Garde", bengali: false },
  { family: "JetBrains Mono", category: "Monospace", bengali: false },
  { family: "Segoe UI", category: "Windows System", bengali: false },
];

export const VIDEO_TRANSITIONS: TransitionOption[] = [
  { id: "none", label: "None", xfade: "none", cssClass: "" },
  { id: "fade", label: "Cross Fade", xfade: "fade", cssClass: "dv-tx-fade" },
  { id: "fadeblack", label: "Fade to Black", xfade: "fadeblack", cssClass: "dv-tx-fadeblack" },
  { id: "fadewhite", label: "Fade to White", xfade: "fadewhite", cssClass: "dv-tx-fadewhite" },
  { id: "dissolve", label: "Film Dissolve", xfade: "dissolve", cssClass: "dv-tx-dissolve" },
  { id: "wipeleft", label: "Wipe Left", xfade: "wipeleft", cssClass: "dv-tx-wipeleft" },
  { id: "wiperight", label: "Wipe Right", xfade: "wiperight", cssClass: "dv-tx-wiperight" },
  { id: "wipeup", label: "Wipe Up", xfade: "wipeup", cssClass: "dv-tx-wipeup" },
  { id: "wipedown", label: "Wipe Down", xfade: "wipedown", cssClass: "dv-tx-wipedown" },
  { id: "slideleft", label: "Slide Left", xfade: "slideleft", cssClass: "dv-tx-slideleft" },
  { id: "slideright", label: "Slide Right", xfade: "slideright", cssClass: "dv-tx-slideright" },
  { id: "slideup", label: "Slide Up", xfade: "slideup", cssClass: "dv-tx-slideup" },
  { id: "slidedown", label: "Slide Down", xfade: "slidedown", cssClass: "dv-tx-slidedown" },
  { id: "smoothleft", label: "Smooth Left", xfade: "smoothleft", cssClass: "dv-tx-smoothleft" },
  { id: "smoothright", label: "Smooth Right", xfade: "smoothright", cssClass: "dv-tx-smoothright" },
  { id: "circleopen", label: "Circle Iris Open", xfade: "circleopen", cssClass: "dv-tx-circleopen" },
  { id: "circleclose", label: "Circle Iris Close", xfade: "circleclose", cssClass: "dv-tx-circleclose" },
  { id: "radial", label: "Radial Sweep", xfade: "radial", cssClass: "dv-tx-radial" },
  { id: "pixelize", label: "Pixelize Dissolve", xfade: "pixelize", cssClass: "dv-tx-pixelize" },
];

export const CAPTION_ANIMATIONS: AnimationOption[] = [
  { id: "none", label: "None (Static)", cssClass: "dv-anim-none", assTag: "Static" },
  { id: "fade_in_out", label: "Smooth Fade", cssClass: "dv-anim-fade", assTag: "\\fad(220,180)" },
  { id: "pop_scale", label: "Pop Scale", cssClass: "dv-anim-pop", assTag: "\\t(\\fscx114\\fscy114)" },
  { id: "bounce_in", label: "Elastic Bounce", cssClass: "dv-anim-bounce", assTag: "\\fscx65\\t(\\fscx116)\\t(\\fscx100)" },
  { id: "slide_up", label: "Slide Up", cssClass: "dv-anim-slide-up", assTag: "\\move(x,y+40,x,y)" },
  { id: "slide_down", label: "Slide Down", cssClass: "dv-anim-slide-down", assTag: "\\move(x,y-40,x,y)" },
  { id: "slide_left", label: "Slide Left", cssClass: "dv-anim-slide-left", assTag: "\\move(x+70,y,x,y)" },
  { id: "slide_right", label: "Slide Right", cssClass: "dv-anim-slide-right", assTag: "\\move(x-70,y,x,y)" },
  { id: "zoom_in", label: "Zoom In", cssClass: "dv-anim-zoom-in", assTag: "\\fscx75\\t(\\fscx100)" },
  { id: "zoom_out", label: "Zoom Out", cssClass: "dv-anim-zoom-out", assTag: "\\fscx130\\t(\\fscx100)" },
  { id: "blur_reveal", label: "Blur Reveal", cssClass: "dv-anim-blur", assTag: "\\blur8\\t(\\blur0)" },
  { id: "glow_pulse", label: "Glow Pulse", cssClass: "dv-anim-pulse", assTag: "\\t(\\bord4)\\t(\\bord2)" },
  { id: "stretch_x", "label": "Horizontal Stretch", cssClass: "dv-anim-stretch-x", assTag: "\\fscx135\\fscy85\\t(\\fscx100\\fscy100)" },
  { id: "squash_y", label: "Vertical Squash", cssClass: "dv-anim-squash-y", assTag: "\\fscx85\\fscy130\\t(\\fscx100\\fscy100)" },
  { id: "tilt_in", label: "Kinetic Tilt", cssClass: "dv-anim-tilt", assTag: "\\frz-6\\t(\\frz0)" },
  { id: "flip_up", label: "3D Flip Up", cssClass: "dv-anim-flip", assTag: "\\frx75\\t(\\frx0)" },
  { id: "typewriter_fade", label: "Soft Type Reveal", cssClass: "dv-anim-typewriter", assTag: "\\fad(340,100)\\t(\\fscx100)" },
  { id: "letter_expand", label: "Tracking Expand", cssClass: "dv-anim-tracking", assTag: "\\fsp8\\t(\\fsp0)" },
  { id: "flash_highlight", label: "Accent Flash", cssClass: "dv-anim-flash", assTag: "\\t(\\1c&H00FFFF&)\\t(\\1c)" },
  { id: "drop_bounce", label: "Drop & Settle", cssClass: "dv-anim-drop", assTag: "\\move(x,y-50,x,y)\\t(\\fscy92)" },
];

export interface StudioTemplate {
  id: string;
  name: string;
  tag: string;
  description: string;
  font_family: string;
  font_weight: FontWeightId;
  font_size: number;
  text_color: string;
  bg_color: string;
  bg_opacity: number;
  outline_color: string;
  outline_width: number;
  position: "bottom" | "center" | "top";
  animation: string;
  intro_transition: string;
  outro_transition: string;
  overlay_badge?: string;
  shape_pattern?: {
    shape: "rect" | "circle" | "pill" | "star";
    pattern: "single" | "grid_2x2" | "dots" | "frame";
    fill_color: string;
  };
  sample_captions: Array<{ start: number; end: number; text: string }>;
}

export const TEMPLATE_CATALOG: StudioTemplate[] = [
  {
    id: "tpl_bn_tech",
    name: "Bengali Tech Explainer",
    tag: "BN + EN",
    description: "Nirmala UI Bold + Electric Blue pill + Pop Scale + Cross Fade",
    font_family: "Nirmala UI",
    font_weight: "bold",
    font_size: 30,
    text_color: "#FFFFFF",
    bg_color: "#0075FF",
    bg_opacity: 0.88,
    outline_color: "#000000",
    outline_width: 0,
    position: "bottom",
    animation: "pop_scale",
    intro_transition: "fade",
    outro_transition: "fadeblack",
    overlay_badge: "TECH EXPLAINER",
    sample_captions: [
      { start: 0.3, end: 3.3, text: "আজ আমরা দেখব AI ভিডিও এডিটিং!" },
      { start: 3.6, end: 7.0, text: "100% Local Processing — Fast & Private." },
      { start: 7.4, end: 11.2, text: "এখনই ট্রাই করুন Devil Video স্টুডিও।" },
    ],
  },
  {
    id: "tpl_viral_shorts",
    name: "Viral Shorts Hook",
    tag: "High Contrast",
    description: "Montserrat Black + Yellow Pop + Bounce In + Wipe Left",
    font_family: "Montserrat",
    font_weight: "black",
    font_size: 36,
    text_color: "#FDE047",
    bg_color: "#09090B",
    bg_opacity: 0.82,
    outline_color: "#000000",
    outline_width: 3,
    position: "center",
    animation: "bounce_in",
    intro_transition: "wipeleft",
    outro_transition: "slideleft",
    overlay_badge: "MUST WATCH",
    sample_captions: [
      { start: 0.2, end: 2.8, text: "STOP SCROLLING! Watch this trick." },
      { start: 3.0, end: 6.4, text: "Edit Bengali & English clips in seconds." },
      { start: 6.8, end: 10.5, text: "Export crisp 1080p MP4 with zero fees." },
    ],
  },
  {
    id: "tpl_cinema_doc",
    name: "Cinematic Documentary",
    tag: "Editorial",
    description: "Playfair Display + Clean Outline + Blur Reveal + Fade Black",
    font_family: "Playfair Display",
    font_weight: "semibold",
    font_size: 32,
    text_color: "#F8FAFC",
    bg_color: "#000000",
    bg_opacity: 0,
    outline_color: "#000000",
    outline_width: 3,
    position: "bottom",
    animation: "blur_reveal",
    intro_transition: "fadeblack",
    outro_transition: "fadeblack",
    shape_pattern: { shape: "rect", pattern: "frame", fill_color: "#F59E0B" },
    sample_captions: [
      { start: 0.5, end: 4.0, text: "Every frame tells a quiet story." },
      { start: 4.4, end: 8.2, text: "Crafted locally with studio precision." },
      { start: 8.6, end: 11.6, text: "Devil Video Documentary Series." },
    ],
  },
  {
    id: "tpl_podcast_clip",
    name: "Podcast Highlight",
    tag: "Audio First",
    description: "Space Grotesk + Violet Glass + Slide Up + Smooth Left",
    font_family: "Space Grotesk",
    font_weight: "bold",
    font_size: 30,
    text_color: "#FFFFFF",
    bg_color: "#4C1D95",
    bg_opacity: 0.82,
    outline_color: "#000000",
    outline_width: 1,
    position: "bottom",
    animation: "slide_up",
    intro_transition: "smoothleft",
    outro_transition: "smoothright",
    overlay_badge: "PODCAST CLIP",
    shape_pattern: { shape: "circle", pattern: "dots", fill_color: "#8B5CF6" },
    sample_captions: [
      { start: 0.4, end: 3.6, text: "Here is the biggest takeaway from today..." },
      { start: 3.9, end: 7.5, text: "Auto-cut silence saves hours of editing." },
      { start: 7.9, end: 11.3, text: "Drop your thoughts in the comments!" },
    ],
  },
  {
    id: "tpl_bn_story",
    name: "Bengali Poetry & Story",
    tag: "বাংলা সাহিত্য",
    description: "Tiro Bangla + Warm Amber Box + Smooth Fade + Dissolve",
    font_family: "Tiro Bangla",
    font_weight: "regular",
    font_size: 31,
    text_color: "#FEF3C7",
    bg_color: "#451A03",
    bg_opacity: 0.78,
    outline_color: "#000000",
    outline_width: 1.5,
    position: "bottom",
    animation: "fade_in_out",
    intro_transition: "dissolve",
    outro_transition: "dissolve",
    sample_captions: [
      { start: 0.4, end: 3.8, text: "বাংলার আকাশে আজ নতুন গল্পের সূচনা।" },
      { start: 4.2, end: 7.8, text: "প্রতিটি শব্দে মিশে আছে অনুভূতির ছোঁয়া।" },
      { start: 8.2, end: 11.5, text: "নিজের ভাষায় তৈরি করুন অসাধারণ ভিডিও।" },
    ],
  },
  {
    id: "tpl_product_launch",
    name: "Product Launch Promo",
    tag: "Promo",
    description: "Poppins ExtraBold + Crisp White Badge + Zoom In + Circle Open",
    font_family: "Poppins",
    font_weight: "extrabold",
    font_size: 32,
    text_color: "#09090B",
    bg_color: "#FFFFFF",
    bg_opacity: 0.92,
    outline_color: "#FFFFFF",
    outline_width: 0,
    position: "bottom",
    animation: "zoom_in",
    intro_transition: "circleopen",
    outro_transition: "circleclose",
    overlay_badge: "NEW RELEASE",
    shape_pattern: { shape: "star", pattern: "grid_2x2", fill_color: "#38BDF8" },
    sample_captions: [
      { start: 0.3, end: 3.4, text: "Introducing Devil Video 2.0 Studio." },
      { start: 3.8, end: 7.2, text: "30 AI Voices, 29 Fonts & 18 Transitions." },
      { start: 7.6, end: 11.4, text: "Build, Trim, Caption & Export in 1 click." },
    ],
  },
  {
    id: "tpl_news_ticker",
    name: "Breaking News Banner",
    tag: "Broadcast",
    description: "Oswald Bold + Crimson Broadcast Box + Slide Left + Wipe Right",
    font_family: "Oswald",
    font_weight: "bold",
    font_size: 32,
    text_color: "#FFFFFF",
    bg_color: "#B91C1C",
    bg_opacity: 0.9,
    outline_color: "#000000",
    outline_width: 1,
    position: "bottom",
    animation: "slide_left",
    intro_transition: "wiperight",
    outro_transition: "wipeleft",
    overlay_badge: "BREAKING NEWS",
    sample_captions: [
      { start: 0.3, end: 3.5, text: "LIVE UPDATE: Local AI Editing Hits 100% Speed." },
      { start: 3.9, end: 7.6, text: "No cloud uploads needed for Bengali captions." },
      { start: 8.0, end: 11.5, text: "Stay tuned for more live studio coverage." },
    ],
  },
  {
    id: "tpl_minimal_edu",
    name: "Clean Tutorial & Course",
    tag: "Education",
    description: "Hind Siliguri + Soft Glass + Typewriter Reveal + Fade",
    font_family: "Hind Siliguri",
    font_weight: "semibold",
    font_size: 29,
    text_color: "#E2E8F0",
    bg_color: "#0F172A",
    bg_opacity: 0.8,
    outline_color: "#000000",
    outline_width: 1,
    position: "bottom",
    animation: "typewriter_fade",
    intro_transition: "fade",
    outro_transition: "fade",
    sample_captions: [
      { start: 0.4, end: 3.6, text: "Step 1: Upload your video to the timeline." },
      { start: 4.0, end: 7.6, text: "ধাপ ২: অটো-ক্যাপশন এবং ভয়েসওভার যোগ করুন।" },
      { start: 8.0, end: 11.4, text: "Step 3: Export MP4 & .SRT instantly." },
    ],
  },
];

export const OVERLAY_BADGE_PRESETS = [
  { label: "LIVE ●", bg_color: "#DC2626", text_color: "#FFFFFF" },
  { label: "REC ●", bg_color: "#B91C1C", text_color: "#FEE2E2" },
  { label: "SUBSCRIBE", bg_color: "#0075FF", text_color: "#FFFFFF" },
  { label: "4K UHD", bg_color: "#18181B", text_color: "#FDE047" },
  { label: "বাংলা • BN", bg_color: "#059669", text_color: "#FFFFFF" },
  { label: "NEW", bg_color: "#7C3AED", text_color: "#FFFFFF" },
];

export type ElementLibraryCategory = "All" | "Titles" | "Social" | "Subscribe" | "Icons" | "Stickers" | "Shapes";

export interface ElementLibraryPreset {
  id: string;
  name: string;
  categories: ElementLibraryCategory[];
  tab: "elements" | "stickers" | "shapes";
  defaultText: string;
  font_family: string;
  font_size: number;
  text_color: string;
  bg_color: string;
  bg_enabled: boolean;
  shadow_enabled: boolean;
  shadow_color: string;
  x: number;
  y: number;
  width: number;
  shapePreset?: {
    shape: "rect" | "circle" | "pill" | "star" | "triangle" | "arrow" | "line";
    pattern: "single" | "grid_2x2" | "grid_3x3" | "dots" | "stripes" | "frame";
    fill_color: string;
    stroke_color: string;
  };
}

export const ELEMENT_LIBRARY_PRESETS: ElementLibraryPreset[] = [
  {
    id: "modern_text",
    name: "Modern Text",
    categories: ["All", "Titles"],
    tab: "elements",
    defaultText: "Explore the World",
    font_family: "Pacifico",
    font_size: 46,
    text_color: "#FACC15",
    bg_color: "#181826",
    bg_enabled: false,
    shadow_enabled: true,
    shadow_color: "#000000",
    x: 56,
    y: 66,
    width: 48,
  },
  {
    id: "subscribe_btn",
    name: "Subscribe Button",
    categories: ["All", "Subscribe", "Social"],
    tab: "elements",
    defaultText: "SUBSCRIBE",
    font_family: "Inter",
    font_size: 22,
    text_color: "#FFFFFF",
    bg_color: "#EF4444",
    bg_enabled: true,
    shadow_enabled: true,
    shadow_color: "#000000",
    x: 50,
    y: 78,
    width: 24,
  },
  {
    id: "bell_icon",
    name: "Bell Icon",
    categories: ["All", "Subscribe", "Icons"],
    tab: "elements",
    defaultText: "Bell Reminder",
    font_family: "Inter",
    font_size: 22,
    text_color: "#38BDF8",
    bg_color: "#0EA5E9",
    bg_enabled: false,
    shadow_enabled: true,
    shadow_color: "#0284C7",
    x: 78,
    y: 26,
    width: 14,
  },
  {
    id: "like_badge",
    name: "Like Badge",
    categories: ["All", "Social"],
    tab: "elements",
    defaultText: "LIKE",
    font_family: "Montserrat",
    font_size: 22,
    text_color: "#FFFFFF",
    bg_color: "#2563EB",
    bg_enabled: true,
    shadow_enabled: true,
    shadow_color: "#EC4899",
    x: 24,
    y: 76,
    width: 20,
  },
  {
    id: "curved_arrow",
    name: "Arrow",
    categories: ["All", "Icons", "Shapes"],
    tab: "elements",
    defaultText: "Arrow",
    font_family: "Inter",
    font_size: 20,
    text_color: "#EF4444",
    bg_color: "#EF4444",
    bg_enabled: false,
    shadow_enabled: true,
    shadow_color: "#000000",
    x: 52,
    y: 44,
    width: 16,
  },
  {
    id: "brush_stroke",
    name: "Brush Stroke",
    categories: ["All", "Titles", "Shapes"],
    tab: "elements",
    defaultText: "Highlight",
    font_family: "Pacifico",
    font_size: 28,
    text_color: "#FACC15",
    bg_color: "#FACC15",
    bg_enabled: false,
    shadow_enabled: true,
    shadow_color: "#000000",
    x: 52,
    y: 72,
    width: 30,
  },
  {
    id: "lower_third",
    name: "Lower Third",
    categories: ["All", "Titles", "Social"],
    tab: "elements",
    defaultText: "John Doe | Vlogger",
    font_family: "Inter",
    font_size: 20,
    text_color: "#0F172A",
    bg_color: "#F8FAFC",
    bg_enabled: true,
    shadow_enabled: true,
    shadow_color: "#000000",
    x: 26,
    y: 80,
    width: 30,
  },
  {
    id: "corner_frame",
    name: "Frame",
    categories: ["All", "Shapes", "Icons"],
    tab: "elements",
    defaultText: "Frame",
    font_family: "Inter",
    font_size: 18,
    text_color: "#FFFFFF",
    bg_color: "#111827",
    bg_enabled: false,
    shadow_enabled: true,
    shadow_color: "#000000",
    x: 50,
    y: 50,
    width: 60,
  },
  {
    id: "neon_heart",
    name: "Heart",
    categories: ["All", "Social", "Icons"],
    tab: "elements",
    defaultText: "Heart",
    font_family: "Inter",
    font_size: 22,
    text_color: "#EC4899",
    bg_color: "#EC4899",
    bg_enabled: false,
    shadow_enabled: true,
    shadow_color: "#DB2777",
    x: 76,
    y: 30,
    width: 15,
  },
  {
    id: "sticker_fire",
    name: "Trending Fire",
    categories: ["All", "Social", "Stickers"],
    tab: "stickers",
    defaultText: "TRENDING",
    font_family: "Montserrat",
    font_size: 22,
    text_color: "#FFFFFF",
    bg_color: "#EA580C",
    bg_enabled: true,
    shadow_enabled: true,
    shadow_color: "#000000",
    x: 78,
    y: 22,
    width: 22,
  },
  {
    id: "sticker_live",
    name: "Live Badge",
    categories: ["All", "Social", "Stickers"],
    tab: "stickers",
    defaultText: "LIVE",
    font_family: "Inter",
    font_size: 20,
    text_color: "#FFFFFF",
    bg_color: "#DC2626",
    bg_enabled: true,
    shadow_enabled: true,
    shadow_color: "#000000",
    x: 16,
    y: 16,
    width: 16,
  },
  {
    id: "sticker_star",
    name: "Star Pick",
    categories: ["All", "Icons", "Stickers"],
    tab: "stickers",
    defaultText: "TOP PICK",
    font_family: "Poppins",
    font_size: 20,
    text_color: "#0F172A",
    bg_color: "#FACC15",
    bg_enabled: true,
    shadow_enabled: true,
    shadow_color: "#000000",
    x: 80,
    y: 20,
    width: 20,
  },
];

export interface TextHeadingPreset {
  id: string;
  tag: "H1" | "H2" | "H3" | "H4" | "H5" | "H6";
  label: string;
  defaultText: string;
  font_family: string;
  font_size: number;
  bold: boolean;
  previewPx: number;
  text_color: string;
}

export const TEXT_HEADING_PRESETS: TextHeadingPreset[] = [
  {
    id: "text_h1",
    tag: "H1",
    label: "Heading 1",
    defaultText: "Heading 1",
    font_family: "Montserrat",
    font_size: 64,
    bold: true,
    previewPx: 20,
    text_color: "#FFFFFF",
  },
  {
    id: "text_h2",
    tag: "H2",
    label: "Heading 2",
    defaultText: "Heading 2",
    font_family: "Montserrat",
    font_size: 52,
    bold: true,
    previewPx: 17,
    text_color: "#F8FAFC",
  },
  {
    id: "text_h3",
    tag: "H3",
    label: "Heading 3",
    defaultText: "Heading 3",
    font_family: "Poppins",
    font_size: 40,
    bold: true,
    previewPx: 15,
    text_color: "#F1F5F9",
  },
  {
    id: "text_h4",
    tag: "H4",
    label: "Heading 4",
    defaultText: "Heading 4",
    font_family: "Poppins",
    font_size: 32,
    bold: true,
    previewPx: 13.5,
    text_color: "#E2E8F0",
  },
  {
    id: "text_h5",
    tag: "H5",
    label: "Heading 5",
    defaultText: "Heading 5",
    font_family: "Inter",
    font_size: 26,
    bold: false,
    previewPx: 12,
    text_color: "#CBD5E1",
  },
  {
    id: "text_h6",
    tag: "H6",
    label: "Heading 6",
    defaultText: "Heading 6",
    font_family: "Inter",
    font_size: 20,
    bold: false,
    previewPx: 11,
    text_color: "#94A3B8",
  },
];

export type EffectCategory = "All" | "Basic" | "Blur" | "Color" | "Stylize" | "Retro";

export interface VideoEffectPreset {
  id: string;
  name: string;
  categories: EffectCategory[];
  tab: "effects" | "filters";
  description: string;
  cssFilter: string;
  cssClass: string;
  warmFlare?: boolean;
}

export const VIDEO_EFFECT_PRESETS: VideoEffectPreset[] = [
  {
    id: "none",
    name: "None",
    categories: ["All"],
    tab: "effects",
    description: "No video effect or motion.",
    cssFilter: "none",
    cssClass: "",
  },
  {
    id: "fade",
    name: "Fade",
    categories: ["All", "Basic"],
    tab: "effects",
    description: "Smooth fade in/out transition.",
    cssFilter: "none",
    cssClass: "dv-fx-fade",
  },
  {
    id: "zoom_in",
    name: "Zoom In",
    categories: ["All", "Basic"],
    tab: "effects",
    description: "Gradual smooth zoom-in motion.",
    cssFilter: "none",
    cssClass: "dv-fx-zoom-in",
  },
  {
    id: "zoom_out",
    name: "Zoom Out",
    categories: ["All", "Basic"],
    tab: "effects",
    description: "Smooth cinematic zoom-out reveal.",
    cssFilter: "none",
    cssClass: "dv-fx-zoom-out",
  },
  {
    id: "blur",
    name: "Blur",
    categories: ["All", "Blur"],
    tab: "effects",
    description: "Soft Gaussian atmospheric depth blur.",
    cssFilter: "blur(3px)",
    cssClass: "",
  },
  {
    id: "shake",
    name: "Shake",
    categories: ["All", "Stylize"],
    tab: "effects",
    description: "Dynamic handheld kinetic camera shake.",
    cssFilter: "none",
    cssClass: "dv-fx-shake",
  },
  {
    id: "rotate",
    name: "Rotate",
    categories: ["All", "Stylize"],
    tab: "effects",
    description: "Subtle rotating tilt framing motion.",
    cssFilter: "none",
    cssClass: "dv-fx-rotate",
  },
  {
    id: "glitch",
    name: "Glitch",
    categories: ["All", "Stylize"],
    tab: "effects",
    description: "Chromatic digital glitch flash pulse.",
    cssFilter: "contrast(1.18) saturate(1.35)",
    cssClass: "dv-fx-glitch",
  },
  {
    id: "vintage",
    name: "Vintage",
    categories: ["All", "Retro", "Color"],
    tab: "filters",
    description: "Warm analog film look & subtle contrast.",
    cssFilter: "sepia(0.45) contrast(1.12) saturate(1.15)",
    cssClass: "",
  },
  {
    id: "bw",
    name: "B&W",
    categories: ["All", "Color", "Retro"],
    tab: "filters",
    description: "Classic crisp high-contrast monochrome.",
    cssFilter: "grayscale(1) contrast(1.18)",
    cssClass: "",
  },
  {
    id: "sepia",
    name: "Sepia",
    categories: ["All", "Color", "Retro"],
    tab: "filters",
    description: "Rich golden archival sepia color grade.",
    cssFilter: "sepia(0.88) contrast(1.05)",
    cssClass: "",
  },
  {
    id: "dreamy",
    name: "Dreamy",
    categories: ["All", "Blur", "Stylize"],
    tab: "filters",
    description: "Soft pastel bloom and glowing highlights.",
    cssFilter: "blur(1.2px) brightness(1.12) saturate(1.28)",
    cssClass: "",
  },
  {
    id: "light_leak",
    name: "Light Leak",
    categories: ["All", "Color", "Stylize"],
    tab: "filters",
    description: "Warm sunset prism flare over frame edges.",
    cssFilter: "brightness(1.08) saturate(1.25)",
    cssClass: "",
    warmFlare: true,
  },
];

export interface CanvasSizePreset {
  id: string;
  label: string;
  platform: string;
  ratio: string;
  width: number;
  height: number;
}

export const CANVAS_SIZE_PRESETS: CanvasSizePreset[] = [
  { id: "desktop_16_9", label: "Desktop Video", platform: "YouTube / Web", ratio: "16:9", width: 1920, height: 1080 },
  { id: "mobile_9_16", label: "Mobile Video", platform: "Reels / Shorts / TikTok", ratio: "9:16", width: 1080, height: 1920 },
  { id: "fb_story", label: "Facebook Story", platform: "FB / IG Story", ratio: "9:16", width: 1080, height: 1920 },
  { id: "square_1_1", label: "Square Post", platform: "Instagram / FB Feed", ratio: "1:1", width: 1080, height: 1080 },
  { id: "portrait_4_5", label: "Portrait Feed", platform: "Facebook / IG Post", ratio: "4:5", width: 1080, height: 1350 },
  { id: "cinema_21_9", label: "Cinema Wide", platform: "Ultrawide Film", ratio: "21:9", width: 2560, height: 1080 },
];

