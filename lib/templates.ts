/**
 * Design templates for label sheets.
 *
 * A template is a bundle of style settings copied into a sheet when it is
 * created (or when the user picks "Change Design" in the editor). The label
 * editor (public/label-editor.html) renders these settings, and
 * app/app/TemplatePreview.tsx draws the picker previews from them, so a new
 * setting needs support in both places.
 *
 * Printing removes the card's own border (labels are die-cut, so a border
 * would never line up), so the looks that set designs apart are the parts
 * that do print: background colour, typefaces, the inner `frame`, the
 * `ornament` above the dish name and the divider.
 */

export type FrameStyle = "none" | "line" | "double" | "deco" | "corners" | "stitched" | "bar";
export type OrnamentStyle = "none" | "fleuron" | "star" | "diamond" | "sprig";

export type LabelTemplate = {
  id: string;
  name: string;
  description: string;
  category: string;
  proOnly: boolean;

  /** Example dish shown on the template's preview card. */
  sample: { title: string; description: string; diets: string[] };

  settings: {
    themeName?: string;

    /* Colors */
    backgroundColor?: string;
    textColor?: string;
    accentColor?: string;
    descColor?: string;

    /* Fonts */
    fontFamily?: string;
    descFont?: string;
    allergenFont?: string;
    foodNameSize?: number;
    descSize?: number;
    dietTextSize?: number;
    foodBold?: boolean;
    foodItalic?: boolean;
    descItalic?: boolean;
    /** "upper" sets dish names in capitals. */
    titleCase?: "none" | "upper";
    /** Extra letter spacing for dish names, in em. */
    titleTracking?: number;

    /* Layout */
    align?: "left" | "center" | "right";
    padding?: number;
    cardGap?: number;

    /* Card border (on screen only; printing removes it) */
    showBorder?: boolean;
    borderColor?: string;
    borderWidth?: number;
    borderRadius?: number;
    borderStyle?: "none" | "classic" | "elegant" | "double" | "gold-frame" | "modern";

    /* Printed decoration */
    frame?: FrameStyle;
    frameColor?: string;
    ornament?: OrnamentStyle;
    divider?: "none" | "line" | "elegant" | "floral" | "modern";

    /* Decorative assets */
    backgroundTexture?: string;
    backgroundImage?: string;

    /* Logo */
    showLogo?: boolean;
    logoPosition?: "top" | "left" | "right" | "center";
  };
};

/** Google Fonts used by the templates. Keep in sync with the <link> in public/label-editor.html. */
export const TEMPLATE_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Bitter:ital,wght@0,400;0,700;1,400&family=Caveat:wght@500;700&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=DM+Serif+Display:ital@0;1&family=Josefin+Sans:wght@400;600;700&family=Lora:ital,wght@0,400;0,600;1,400&family=Montserrat:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400;1,600&display=swap";

export const LABEL_TEMPLATES: LabelTemplate[] = [
  {
    id: "classic-white",
    name: "Classic",
    description: "Timeless serif on crisp white.",
    category: "Everyday",
    proOnly: false,
    sample: { title: "Chicken Marsala", description: "mushrooms, marsala wine sauce", diets: ["Gluten Free", "Nut Free"] },
    settings: {
      themeName: "Classic",
      backgroundColor: "#ffffff",
      textColor: "#1f2937",
      accentColor: "#6b7280",
      descColor: "#6b7280",
      fontFamily: "Lora",
      descFont: "Lora",
      allergenFont: "Lora",
      foodNameSize: 24,
      descSize: 12,
      dietTextSize: 11,
      foodBold: true,
      foodItalic: false,
      descItalic: true,
      titleCase: "none",
      titleTracking: 0,
      align: "center",
      showBorder: true,
      borderColor: "#d1d5db",
      borderWidth: 1,
      borderRadius: 8,
      borderStyle: "classic",
      frame: "none",
      ornament: "none",
      divider: "line",
      logoPosition: "top",
    },
  },

  {
    id: "minimal-modern",
    name: "Minimal Modern",
    description: "Clean capitals with plenty of air.",
    category: "Everyday",
    proOnly: false,
    sample: { title: "Seared Salmon", description: "citrus beurre blanc", diets: ["Gluten Free", "Egg Free"] },
    settings: {
      themeName: "Minimal Modern",
      backgroundColor: "#ffffff",
      textColor: "#111827",
      accentColor: "#111827",
      descColor: "#6b7280",
      fontFamily: "Montserrat",
      descFont: "Montserrat",
      allergenFont: "Montserrat",
      foodNameSize: 18,
      descSize: 11,
      dietTextSize: 10,
      foodBold: true,
      foodItalic: false,
      descItalic: false,
      titleCase: "upper",
      titleTracking: 0.12,
      align: "center",
      showBorder: true,
      borderColor: "#e5e7eb",
      borderWidth: 1,
      borderRadius: 4,
      borderStyle: "classic",
      frame: "none",
      ornament: "none",
      divider: "line",
      logoPosition: "top",
    },
  },

  {
    id: "black-tie",
    name: "Black Tie",
    description: "Ivory and gold on black for formal galas.",
    category: "Formal",
    proOnly: true,
    sample: { title: "Filet Mignon", description: "truffle demi-glace, crispy shallots", diets: ["Gluten Free"] },
    settings: {
      themeName: "Black Tie",
      backgroundColor: "#111111",
      textColor: "#f5efe0",
      accentColor: "#c9a45c",
      descColor: "#cfc6b4",
      fontFamily: "Playfair Display",
      descFont: "Cormorant Garamond",
      allergenFont: "Cormorant Garamond",
      foodNameSize: 24,
      descSize: 14,
      dietTextSize: 13,
      foodBold: false,
      foodItalic: false,
      descItalic: true,
      titleCase: "none",
      titleTracking: 0.02,
      align: "center",
      showBorder: false,
      borderColor: "#c9a45c",
      borderWidth: 1,
      borderRadius: 4,
      borderStyle: "none",
      frame: "line",
      frameColor: "#c9a45c",
      ornament: "diamond",
      divider: "elegant",
      logoPosition: "top",
    },
  },

  {
    id: "elegant-wedding",
    name: "Garden Wedding",
    description: "Soft sage script feel with corner flourishes.",
    category: "Wedding",
    proOnly: true,
    sample: { title: "Herb Roasted Chicken", description: "lemon, thyme, pan jus", diets: ["Gluten Free", "Dairy Free"] },
    settings: {
      themeName: "Garden Wedding",
      backgroundColor: "#fbf7f1",
      textColor: "#45563f",
      accentColor: "#9a8a62",
      descColor: "#6f6a5c",
      fontFamily: "Cormorant Garamond",
      descFont: "Cormorant Garamond",
      allergenFont: "Cormorant Garamond",
      foodNameSize: 28,
      descSize: 14,
      dietTextSize: 13,
      foodBold: true,
      foodItalic: true,
      descItalic: false,
      titleCase: "none",
      titleTracking: 0,
      align: "center",
      showBorder: true,
      borderColor: "#e4d9c6",
      borderWidth: 1,
      borderRadius: 10,
      borderStyle: "classic",
      frame: "corners",
      frameColor: "#b6a272",
      ornament: "fleuron",
      divider: "none",
      logoPosition: "top",
    },
  },

  {
    id: "gatsby-deco",
    name: "Gatsby Deco",
    description: "1920s Art Deco in champagne and navy.",
    category: "Formal",
    proOnly: true,
    sample: { title: "Lobster Thermidor", description: "brandy cream, gruyère crust", diets: ["Contains Shellfish", "Contains Dairy"] },
    settings: {
      themeName: "Gatsby Deco",
      backgroundColor: "#0f1b2d",
      textColor: "#ecdcae",
      accentColor: "#d4af37",
      descColor: "#bfb79f",
      fontFamily: "Josefin Sans",
      descFont: "Josefin Sans",
      allergenFont: "Josefin Sans",
      foodNameSize: 19,
      descSize: 11,
      dietTextSize: 10,
      foodBold: true,
      foodItalic: false,
      descItalic: false,
      titleCase: "upper",
      titleTracking: 0.16,
      align: "center",
      showBorder: false,
      borderColor: "#d4af37",
      borderWidth: 1,
      borderRadius: 2,
      borderStyle: "none",
      frame: "deco",
      frameColor: "#d4af37",
      ornament: "none",
      divider: "line",
      logoPosition: "top",
    },
  },

  {
    id: "rustic-farmhouse",
    name: "Rustic Farmhouse",
    description: "Kraft paper, slab serif and a stitched edge.",
    category: "Casual",
    proOnly: true,
    sample: { title: "Maple Glazed Carrots", description: "brown butter, fresh dill", diets: ["Vegetarian", "Gluten Free"] },
    settings: {
      themeName: "Rustic Farmhouse",
      backgroundColor: "#efe3cc",
      textColor: "#3d2b1f",
      accentColor: "#8b5e34",
      descColor: "#5c4632",
      fontFamily: "Bitter",
      descFont: "Bitter",
      allergenFont: "Bitter",
      foodNameSize: 22,
      descSize: 12,
      dietTextSize: 11,
      foodBold: true,
      foodItalic: false,
      descItalic: true,
      titleCase: "none",
      titleTracking: 0,
      align: "center",
      showBorder: true,
      borderColor: "#c9ad85",
      borderWidth: 1,
      borderRadius: 6,
      borderStyle: "classic",
      frame: "stitched",
      frameColor: "#8b5e34",
      ornament: "sprig",
      divider: "none",
      logoPosition: "top",
    },
  },

  {
    id: "bistro-chalkboard",
    name: "Bistro Chalkboard",
    description: "Hand-lettered chalk on slate.",
    category: "Casual",
    proOnly: true,
    sample: { title: "Street Tacos", description: "carnitas, pickled onion, cilantro", diets: ["Gluten Free", "Dairy Free"] },
    settings: {
      themeName: "Bistro Chalkboard",
      backgroundColor: "#2b302e",
      textColor: "#f6f3ec",
      accentColor: "#f2c66d",
      descColor: "#d9d5cb",
      fontFamily: "Caveat",
      descFont: "Lora",
      allergenFont: "Lora",
      foodNameSize: 32,
      descSize: 12,
      dietTextSize: 11,
      foodBold: true,
      foodItalic: false,
      descItalic: true,
      titleCase: "none",
      titleTracking: 0,
      align: "center",
      showBorder: false,
      borderColor: "#2b302e",
      borderWidth: 1,
      borderRadius: 6,
      borderStyle: "none",
      frame: "line",
      frameColor: "rgba(246,243,236,0.55)",
      ornament: "star",
      divider: "none",
      logoPosition: "top",
    },
  },

  {
    id: "holiday-gold",
    name: "Holiday Evergreen",
    description: "Deep evergreen, cream and gold for the season.",
    category: "Seasonal",
    proOnly: true,
    sample: { title: "Cranberry Brie Bites", description: "puff pastry, rosemary honey", diets: ["Vegetarian", "Nut Free"] },
    settings: {
      themeName: "Holiday Evergreen",
      backgroundColor: "#1d3a2a",
      textColor: "#fbf3e4",
      accentColor: "#d9b25f",
      descColor: "#e3d8c2",
      fontFamily: "DM Serif Display",
      descFont: "Lora",
      allergenFont: "Lora",
      foodNameSize: 24,
      descSize: 12,
      dietTextSize: 11,
      foodBold: false,
      foodItalic: false,
      descItalic: true,
      titleCase: "none",
      titleTracking: 0.01,
      align: "center",
      showBorder: false,
      borderColor: "#d9b25f",
      borderWidth: 1,
      borderRadius: 6,
      borderStyle: "none",
      frame: "double",
      frameColor: "#d9b25f",
      ornament: "star",
      divider: "none",
      logoPosition: "top",
    },
  },

  {
    id: "corporate-buffet",
    name: "Corporate",
    description: "Left-aligned and sharp, with a brand-color bar.",
    category: "Business",
    proOnly: true,
    sample: { title: "Braised Short Rib", description: "red wine jus, root vegetables", diets: ["Gluten Free", "Dairy Free"] },
    settings: {
      themeName: "Corporate",
      backgroundColor: "#ffffff",
      textColor: "#0f172a",
      accentColor: "#2563eb",
      descColor: "#475569",
      fontFamily: "Montserrat",
      descFont: "Montserrat",
      allergenFont: "Montserrat",
      foodNameSize: 20,
      descSize: 11,
      dietTextSize: 10,
      foodBold: true,
      foodItalic: false,
      descItalic: false,
      titleCase: "none",
      titleTracking: -0.01,
      align: "left",
      showBorder: true,
      borderColor: "#e2e8f0",
      borderWidth: 1,
      borderRadius: 6,
      borderStyle: "classic",
      frame: "bar",
      frameColor: "#2563eb",
      ornament: "none",
      divider: "none",
      logoPosition: "top",
    },
  },
];

export const DEFAULT_TEMPLATE_ID = "classic-white";

export const DEFAULT_TEMPLATE =
  LABEL_TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE_ID)!;
