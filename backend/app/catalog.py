"""Curated local-first catalogs for 30 Voices, 29 Fonts + 7 Weights, 18 FFmpeg Transitions, and 20 ASS Animations."""

from __future__ import annotations

VOICE_CATALOG: list[dict] = [
    # Bengali (India & Bangladesh) - 8 voices
    {"id": "bn_in_aranya", "name": "Aranya (Bengali Warm Female)", "lang": "bn-IN", "gender": "Female", "style": "Warm Narrator", "rate": 1.0, "pitch_st": 0.5},
    {"id": "bn_in_soumik", "name": "Soumik (Bengali Deep Male)", "lang": "bn-IN", "gender": "Male", "style": "Documentary", "rate": 0.95, "pitch_st": -2.0},
    {"id": "bn_bd_tanisha", "name": "Tanisha (Dhaka Crisp Female)", "lang": "bn-BD", "gender": "Female", "style": "News & Explainer", "rate": 1.04, "pitch_st": 1.0},
    {"id": "bn_bd_rafiq", "name": "Rafiq (Dhaka Conversational Male)", "lang": "bn-BD", "gender": "Male", "style": "Podcast", "rate": 1.0, "pitch_st": -1.0},
    {"id": "bn_in_meghla", "name": "Meghla (Bengali Soft Storyteller)", "lang": "bn-IN", "gender": "Female", "style": "Storytelling", "rate": 0.92, "pitch_st": 1.5},
    {"id": "bn_in_anirban", "name": "Anirban (Bengali Energetic Host)", "lang": "bn-IN", "gender": "Male", "style": "YouTube Host", "rate": 1.08, "pitch_st": 0.0},
    {"id": "bn_bd_farhana", "name": "Farhana (Bengali Calm Tutor)", "lang": "bn-BD", "gender": "Female", "style": "Educational", "rate": 0.96, "pitch_st": 0.0},
    {"id": "bn_in_rudra", "name": "Rudra (Bengali Trailer Bass)", "lang": "bn-IN", "gender": "Male", "style": "Cinematic Trailer", "rate": 0.88, "pitch_st": -4.0},
    # English (US) - 10 voices
    {"id": "en_us_aria", "name": "Aria (US Studio Female)", "lang": "en-US", "gender": "Female", "style": "Studio Clear", "rate": 1.0, "pitch_st": 0.5},
    {"id": "en_us_marcus", "name": "Marcus (US Deep Narrator)", "lang": "en-US", "gender": "Male", "style": "Documentary", "rate": 0.94, "pitch_st": -2.5},
    {"id": "en_us_nova", "name": "Nova (US Energetic Creator)", "lang": "en-US", "gender": "Female", "style": "Short-Form Viral", "rate": 1.1, "pitch_st": 1.2},
    {"id": "en_us_ethan", "name": "Ethan (US Casual Podcast)", "lang": "en-US", "gender": "Male", "style": "Conversational", "rate": 1.02, "pitch_st": -0.5},
    {"id": "en_us_claire", "name": "Claire (US Corporate Crisp)", "lang": "en-US", "gender": "Female", "style": "Product Demo", "rate": 1.0, "pitch_st": 0.0},
    {"id": "en_us_titan", "name": "Titan (US Epic Movie Trailer)", "lang": "en-US", "gender": "Male", "style": "Dramatic Bass", "rate": 0.86, "pitch_st": -4.5},
    {"id": "en_us_chloe", "name": "Chloe (US Friendly Vlog)", "lang": "en-US", "gender": "Female", "style": "Upbeat", "rate": 1.06, "pitch_st": 1.8},
    {"id": "en_us_derek", "name": "Derek (US Tech Reviewer)", "lang": "en-US", "gender": "Male", "style": "Fast Explainer", "rate": 1.08, "pitch_st": -0.8},
    {"id": "en_us_iris", "name": "Iris (US Calm Meditation)", "lang": "en-US", "gender": "Female", "style": "Whisper Soft", "rate": 0.85, "pitch_st": 0.5},
    {"id": "en_us_julian", "name": "Julian (US Classic Radio)", "lang": "en-US", "gender": "Male", "style": "Broadcast", "rate": 0.97, "pitch_st": -1.8},
    # English (UK) - 5 voices
    {"id": "en_gb_eleanor", "name": "Eleanor (UK Editorial Female)", "lang": "en-GB", "gender": "Female", "style": "Editorial", "rate": 0.98, "pitch_st": 0.4},
    {"id": "en_gb_oliver", "name": "Oliver (UK Refined Male)", "lang": "en-GB", "gender": "Male", "style": "Essayist", "rate": 0.96, "pitch_st": -1.5},
    {"id": "en_gb_amelia", "name": "Amelia (UK Bright Presenter)", "lang": "en-GB", "gender": "Female", "style": "Presenter", "rate": 1.04, "pitch_st": 1.0},
    {"id": "en_gb_sebastian", "name": "Sebastian (UK Noir Storyteller)", "lang": "en-GB", "gender": "Male", "style": "Moody", "rate": 0.9, "pitch_st": -3.2},
    {"id": "en_gb_freya", "name": "Freya (UK Newsroom)", "lang": "en-GB", "gender": "Female", "style": "News Anchor", "rate": 1.02, "pitch_st": 0.0},
    # English (India & Australia) + Character/Stylized - 7 voices
    {"id": "en_in_kavya", "name": "Kavya (Indian English Crisp)", "lang": "en-IN", "gender": "Female", "style": "Tutorial", "rate": 1.0, "pitch_st": 0.5},
    {"id": "en_in_aarav", "name": "Aarav (Indian English Host)", "lang": "en-IN", "gender": "Male", "style": "Tech & Finance", "rate": 1.03, "pitch_st": -1.0},
    {"id": "en_au_ruby", "name": "Ruby (Australian Friendly)", "lang": "en-AU", "gender": "Female", "style": "Lifestyle", "rate": 1.05, "pitch_st": 1.0},
    {"id": "en_au_liam", "name": "Liam (Australian Outdoors)", "lang": "en-AU", "gender": "Male", "style": "Adventure", "rate": 1.0, "pitch_st": -1.2},
    {"id": "fx_spark", "name": "Spark (High-Pitch Promo)", "lang": "en-US", "gender": "Neutral", "style": "Animated Promo", "rate": 1.14, "pitch_st": 3.5},
    {"id": "fx_atlas", "name": "Atlas (Ultra-Low Baritone)", "lang": "en-US", "gender": "Male", "style": "Sub-Bass Voice", "rate": 0.88, "pitch_st": -5.5},
    {"id": "fx_echo_synth", "name": "Cyber Vox (Futuristic AI)", "lang": "en-US", "gender": "Neutral", "style": "Sci-Fi Narrator", "rate": 1.0, "pitch_st": -2.0},
]

FONT_WEIGHT_VARIANTS: list[dict] = [
    {"id": "regular", "label": "Regular", "css_weight": 400, "css_style": "normal", "ass_bold": 0, "ass_italic": 0},
    {"id": "medium", "label": "Medium", "css_weight": 500, "css_style": "normal", "ass_bold": 500, "ass_italic": 0},
    {"id": "semibold", "label": "SemiBold", "css_weight": 600, "css_style": "normal", "ass_bold": 600, "ass_italic": 0},
    {"id": "bold", "label": "Bold", "css_weight": 700, "css_style": "normal", "ass_bold": -1, "ass_italic": 0},
    {"id": "extrabold", "label": "ExtraBold", "css_weight": 800, "css_style": "normal", "ass_bold": 800, "ass_italic": 0},
    {"id": "black", "label": "Black", "css_weight": 900, "css_style": "normal", "ass_bold": 900, "ass_italic": 0},
    {"id": "italic", "label": "Italic", "css_weight": 400, "css_style": "italic", "ass_bold": 0, "ass_italic": -1},
]

# 29 curated fonts (Bengali-ready + Editorial + Display + Mono)
FONT_CATALOG: list[dict] = [
    {"family": "Nirmala UI", "category": "Bengali + System", "bengali": True, "ass_name": "Nirmala UI"},
    {"family": "Noto Sans Bengali", "category": "Bengali Sans", "bengali": True, "ass_name": "Noto Sans Bengali"},
    {"family": "Hind Siliguri", "category": "Bengali Modern", "bengali": True, "ass_name": "Hind Siliguri"},
    {"family": "Baloo Da 2", "category": "Bengali Rounded", "bengali": True, "ass_name": "Baloo Da 2"},
    {"family": "Anek Bangla", "category": "Bengali Display", "bengali": True, "ass_name": "Anek Bangla"},
    {"family": "Tiro Bangla", "category": "Bengali Serif", "bengali": True, "ass_name": "Tiro Bangla"},
    {"family": "Galada", "category": "Bengali Script", "bengali": True, "ass_name": "Galada"},
    {"family": "Mina", "category": "Bengali Geometric", "bengali": True, "ass_name": "Mina"},
    {"family": "Atma", "category": "Bengali Playful", "bengali": True, "ass_name": "Atma"},
    {"family": "Kalpurush", "category": "Bengali Classic", "bengali": True, "ass_name": "Kalpurush"},
    {"family": "SolaimanLipi", "category": "Bengali Editorial", "bengali": True, "ass_name": "SolaimanLipi"},
    {"family": "Vrinda", "category": "Bengali System", "bengali": True, "ass_name": "Vrinda"},
    {"family": "Inter", "category": "Sans", "bengali": False, "ass_name": "Inter"},
    {"family": "Mitr", "category": "Rounded Display", "bengali": False, "ass_name": "Mitr"},
    {"family": "Poppins", "category": "Geometric Sans", "bengali": False, "ass_name": "Poppins"},
    {"family": "Montserrat", "category": "Modern Display", "bengali": False, "ass_name": "Montserrat"},
    {"family": "Roboto", "category": "UI Sans", "bengali": False, "ass_name": "Roboto"},
    {"family": "Open Sans", "category": "Humanist Sans", "bengali": False, "ass_name": "Open Sans"},
    {"family": "Lato", "category": "Clean Sans", "bengali": False, "ass_name": "Lato"},
    {"family": "Oswald", "category": "Condensed", "bengali": False, "ass_name": "Oswald"},
    {"family": "Bebas Neue", "category": "Headline Caps", "bengali": False, "ass_name": "Bebas Neue"},
    {"family": "Anton", "category": "Heavy Impact", "bengali": False, "ass_name": "Anton"},
    {"family": "Playfair Display", "category": "Editorial Serif", "bengali": False, "ass_name": "Playfair Display"},
    {"family": "Merriweather", "category": "Readable Serif", "bengali": False, "ass_name": "Merriweather"},
    {"family": "Space Grotesk", "category": "Tech Grotesque", "bengali": False, "ass_name": "Space Grotesk"},
    {"family": "DM Sans", "category": "Minimal Sans", "bengali": False, "ass_name": "DM Sans"},
    {"family": "Syne", "category": "Avant-Garde", "bengali": False, "ass_name": "Syne"},
    {"family": "JetBrains Mono", "category": "Monospace", "bengali": False, "ass_name": "JetBrains Mono"},
    {"family": "Segoe UI", "category": "Windows System", "bengali": False, "ass_name": "Segoe UI"},
]

# 18 Video Transitions mapped to exact FFmpeg xfade filter transition names + CSS preview classes
VIDEO_TRANSITIONS: list[dict] = [
    {"id": "fade", "label": "Cross Fade", "xfade": "fade", "css_class": "dv-tx-fade"},
    {"id": "fadeblack", "label": "Fade to Black", "xfade": "fadeblack", "css_class": "dv-tx-fadeblack"},
    {"id": "fadewhite", "label": "Fade to White", "xfade": "fadewhite", "css_class": "dv-tx-fadewhite"},
    {"id": "dissolve", "label": "Film Dissolve", "xfade": "dissolve", "css_class": "dv-tx-dissolve"},
    {"id": "wipeleft", "label": "Wipe Left", "xfade": "wipeleft", "css_class": "dv-tx-wipeleft"},
    {"id": "wiperight", "label": "Wipe Right", "xfade": "wiperight", "css_class": "dv-tx-wiperight"},
    {"id": "wipeup", "label": "Wipe Up", "xfade": "wipeup", "css_class": "dv-tx-wipeup"},
    {"id": "wipedown", "label": "Wipe Down", "xfade": "wipedown", "css_class": "dv-tx-wipedown"},
    {"id": "slideleft", "label": "Slide Left", "xfade": "slideleft", "css_class": "dv-tx-slideleft"},
    {"id": "slideright", "label": "Slide Right", "xfade": "slideright", "css_class": "dv-tx-slideright"},
    {"id": "slideup", "label": "Slide Up", "xfade": "slideup", "css_class": "dv-tx-slideup"},
    {"id": "slidedown", "label": "Slide Down", "xfade": "slidedown", "css_class": "dv-tx-slidedown"},
    {"id": "smoothleft", "label": "Smooth Left", "xfade": "smoothleft", "css_class": "dv-tx-smoothleft"},
    {"id": "smoothright", "label": "Smooth Right", "xfade": "smoothright", "css_class": "dv-tx-smoothright"},
    {"id": "circleopen", "label": "Circle Iris Open", "xfade": "circleopen", "css_class": "dv-tx-circleopen"},
    {"id": "circleclose", "label": "Circle Iris Close", "xfade": "circleclose", "css_class": "dv-tx-circleclose"},
    {"id": "radial", "label": "Radial Sweep", "xfade": "radial", "css_class": "dv-tx-radial"},
    {"id": "pixelize", "label": "Pixelize Dissolve", "xfade": "pixelize", "css_class": "dv-tx-pixelize"},
]

# 20 Caption & Overlay Animations mapped to CSS keyframes & ASS \t / \move / \fad tags
CAPTION_ANIMATIONS: list[dict] = [
    {"id": "none", "label": "None (Static)", "css_class": "dv-anim-none", "ass_desc": "Static"},
    {"id": "fade_in_out", "label": "Smooth Fade", "css_class": "dv-anim-fade", "ass_desc": "\\fad(220,180)"},
    {"id": "pop_scale", "label": "Pop Scale", "css_class": "dv-anim-pop", "ass_desc": "\\t(0,180,\\fscx114\\fscy114)\\t(180,320,\\fscx100\\fscy100)"},
    {"id": "bounce_in", "label": "Elastic Bounce", "css_class": "dv-anim-bounce", "ass_desc": "\\fscx65\\fscy65\\t(0,160,\\fscx116\\fscy116)\\t(160,280,\\fscx100\\fscy100)"},
    {"id": "slide_up", "label": "Slide Up", "css_class": "dv-anim-slide-up", "ass_desc": "\\move(x,y+40,x,y,0,240)\\fad(160,120)"},
    {"id": "slide_down", "label": "Slide Down", "css_class": "dv-anim-slide-down", "ass_desc": "\\move(x,y-40,x,y,0,240)\\fad(160,120)"},
    {"id": "slide_left", "label": "Slide Left", "css_class": "dv-anim-slide-left", "ass_desc": "\\move(x+70,y,x,y,0,240)\\fad(160,120)"},
    {"id": "slide_right", "label": "Slide Right", "css_class": "dv-anim-slide-right", "ass_desc": "\\move(x-70,y,x,y,0,240)\\fad(160,120)"},
    {"id": "zoom_in", "label": "Zoom In", "css_class": "dv-anim-zoom-in", "ass_desc": "\\fscx75\\fscy75\\t(0,260,\\fscx100\\fscy100)\\fad(180,120)"},
    {"id": "zoom_out", "label": "Zoom Out", "css_class": "dv-anim-zoom-out", "ass_desc": "\\fscx130\\fscy130\\t(0,260,\\fscx100\\fscy100)\\fad(180,120)"},
    {"id": "blur_reveal", "label": "Blur Reveal", "css_class": "dv-anim-blur", "ass_desc": "\\blur8\\t(0,280,\\blur0)\\fad(200,140)"},
    {"id": "glow_pulse", "label": "Glow Pulse", "css_class": "dv-anim-pulse", "ass_desc": "\\t(0,260,\\bord4)\\t(260,520,\\bord2)"},
    {"id": "stretch_x", "label": "Horizontal Stretch", "css_class": "dv-anim-stretch-x", "ass_desc": "\\fscx135\\fscy85\\t(0,220,\\fscx100\\fscy100)"},
    {"id": "squash_y", "label": "Vertical Squash", "css_class": "dv-anim-squash-y", "ass_desc": "\\fscx85\\fscy130\\t(0,220,\\fscx100\\fscy100)"},
    {"id": "tilt_in", "label": "Kinetic Tilt", "css_class": "dv-anim-tilt", "ass_desc": "\\frz-6\\t(0,220,\\frz0)\\fad(150,120)"},
    {"id": "flip_up", "label": "3D Flip Up", "css_class": "dv-anim-flip", "ass_desc": "\\frx75\\t(0,260,\\frx0)\\fad(160,120)"},
    {"id": "typewriter_fade", "label": "Soft Type Reveal", "css_class": "dv-anim-typewriter", "ass_desc": "\\fad(340,100)\\fscx96\\t(0,300,\\fscx100)"},
    {"id": "letter_expand", "label": "Tracking Expand", "css_class": "dv-anim-tracking", "ass_desc": "\\fsp8\\t(0,280,\\fsp0)\\fad(160,120)"},
    {"id": "flash_highlight", "label": "Accent Flash", "css_class": "dv-anim-flash", "ass_desc": "\\t(0,140,\\1c&H00FFFF&)\\t(140,380,\\1c&HFFFFFF&)"},
    {"id": "drop_bounce", "label": "Drop & Settle", "css_class": "dv-anim-drop", "ass_desc": "\\move(x,y-50,x,y,0,220)\\t(220,340,\\fscy92)\\t(340,450,\\fscy100)"},
]
