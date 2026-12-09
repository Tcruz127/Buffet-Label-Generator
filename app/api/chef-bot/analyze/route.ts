import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AnalyzeRequest = {
  foodName?: string;
  description?: string;
  sheetId?: string;
  labelItemId?: string;
};

type AnalyzeResponse = {
  success: boolean;
  matchedIngredients?: string[];
  suggestedDiets?: string[];
  possibleDiets?: string[];
  cannotVerify?: string[];
  confidence?: "low" | "medium" | "high";
  reasoning?: string;
  warnings?: string;
  analysisId?: string;
  error?: string;
};

type IngredientRuleRecord = {
  id: string;
  ingredientName: string;
  normalizedName: string;
  containsGluten: boolean;
  containsDairy: boolean;
  containsEgg: boolean;
  containsSoy: boolean;
  containsNuts: boolean;
  containsShellfish: boolean;
  containsSesame: boolean;
  containsFish: boolean;
  isVegetarian: boolean | null;
  isVegan: boolean | null;
  confidence: string | null;
  notes: string | null;
  source: string | null;
  verified: boolean;
};

type FoodDataCentralSearchResponse = {
  foods?: Array<{
    description?: string;
    ingredients?: string;
    additionalDescriptions?: {
      ingredients?: string;
    };
    lowercaseDescription?: string;
    brandOwner?: string;
    gtinUpc?: string;
  }>;
};

const POSSIBLE_NAME_ONLY_RULES: Array<{
  term: string;
  possibleDiets: string[];
  warning: string;
}> = [
  {
    term: "pesto",
    possibleDiets: ["Contains Nuts", "Contains Dairy"],
    warning: "Pesto often contains nuts and parmesan; recipe details should be confirmed.",
  },
  {
    term: "aioli",
    possibleDiets: ["Contains Eggs"],
    warning: "Aioli typically contains egg; recipe details should be confirmed.",
  },
  {
    term: "tempura",
    possibleDiets: ["Contains Gluten", "Contains Eggs"],
    warning: "Tempura batter often contains wheat and may contain egg; recipe details should be confirmed.",
  },
  {
    term: "teriyaki",
    possibleDiets: ["Contains Soy", "Contains Gluten"],
    warning: "Teriyaki sauce often contains soy sauce and may contain wheat.",
  },
  {
    term: "pizza",
    possibleDiets: ["Contains Gluten"],
    warning: "Pizza crust typically contains wheat unless explicitly marked gluten-free.",
  },
  {
    term: "hollandaise",
    possibleDiets: ["Contains Eggs", "Contains Dairy"],
    warning: "Hollandaise usually contains egg and butter; recipe details should be confirmed.",
  },
  {
    term: "caesar",
    possibleDiets: ["Contains Eggs", "Contains Fish"],
    warning: "Traditional Caesar dressing contains egg and anchovy; verify recipe.",
  },
  {
    term: "bisque",
    possibleDiets: ["Contains Dairy", "Contains Shellfish"],
    warning: "Bisque is typically a cream-based shellfish soup; verify recipe.",
  },
  {
    term: "bouillabaisse",
    possibleDiets: ["Contains Shellfish", "Contains Fish"],
    warning: "Bouillabaisse typically contains shellfish and fish; verify recipe.",
  },
  {
    term: "soufflé",
    possibleDiets: ["Contains Eggs", "Contains Dairy"],
    warning: "Soufflé contains egg and dairy; recipe details should be confirmed.",
  },
  {
    term: "souffle",
    possibleDiets: ["Contains Eggs", "Contains Dairy"],
    warning: "Soufflé contains egg and dairy; recipe details should be confirmed.",
  },
  {
    term: "béarnaise",
    possibleDiets: ["Contains Eggs", "Contains Dairy"],
    warning: "Béarnaise sauce contains egg yolks and clarified butter.",
  },
  {
    term: "bearnaise",
    possibleDiets: ["Contains Eggs", "Contains Dairy"],
    warning: "Béarnaise sauce contains egg yolks and clarified butter.",
  },
  {
    term: "schnitzel",
    possibleDiets: ["Contains Gluten", "Contains Eggs"],
    warning: "Schnitzel is breaded in wheat breadcrumbs and egg wash; verify recipe.",
  },
  {
    term: "katsu",
    possibleDiets: ["Contains Gluten", "Contains Eggs"],
    warning: "Katsu is breaded in panko and egg; verify recipe.",
  },
  {
    term: "tonkatsu",
    possibleDiets: ["Contains Gluten", "Contains Eggs"],
    warning: "Tonkatsu is breaded in panko and egg; verify recipe.",
  },
  {
    term: "pad thai",
    possibleDiets: ["Contains Gluten", "Contains Eggs", "Contains Nuts"],
    warning: "Pad thai often contains soy sauce, egg, and peanuts; verify recipe.",
  },
  {
    term: "satay",
    possibleDiets: ["Contains Nuts"],
    warning: "Satay is typically served with peanut sauce; verify recipe.",
  },
  {
    term: "paella",
    possibleDiets: ["Contains Shellfish", "Contains Fish"],
    warning: "Paella typically contains shellfish and/or fish; verify recipe.",
  },
  {
    term: "quiche",
    possibleDiets: ["Contains Eggs", "Contains Dairy", "Contains Gluten"],
    warning: "Quiche contains egg, dairy, and a wheat pastry crust.",
  },
  {
    term: "risotto",
    possibleDiets: ["Contains Dairy"],
    warning: "Risotto is typically finished with butter and parmesan; verify recipe.",
  },
  {
    term: "stroganoff",
    possibleDiets: ["Contains Dairy"],
    warning: "Stroganoff typically contains sour cream; verify recipe.",
  },
  {
    term: "croquette",
    possibleDiets: ["Contains Gluten", "Contains Dairy", "Contains Eggs"],
    warning: "Croquettes typically contain breadcrumbs, dairy filling, and egg wash.",
  },
  {
    term: "mole",
    possibleDiets: ["Contains Nuts"],
    warning: "Mole sauce often contains almonds, peanuts, or other nuts; verify recipe.",
  },
  {
    term: "romesco",
    possibleDiets: ["Contains Nuts"],
    warning: "Romesco sauce is typically made with almonds or hazelnuts.",
  },
  {
    term: "profiterole",
    possibleDiets: ["Contains Gluten", "Contains Dairy", "Contains Eggs"],
    warning: "Profiteroles are choux pastry filled with cream — contain gluten, dairy, and egg.",
  },
  {
    term: "eclair",
    possibleDiets: ["Contains Gluten", "Contains Dairy", "Contains Eggs"],
    warning: "Éclairs are choux pastry filled with cream — contain gluten, dairy, and egg.",
  },
  {
    term: "choux",
    possibleDiets: ["Contains Gluten", "Contains Dairy", "Contains Eggs"],
    warning: "Choux pastry contains wheat, butter, and egg.",
  },
  {
    term: "crème brûlée",
    possibleDiets: ["Contains Eggs", "Contains Dairy"],
    warning: "Crème brûlée contains cream and egg yolks.",
  },
  {
    term: "creme brulee",
    possibleDiets: ["Contains Eggs", "Contains Dairy"],
    warning: "Crème brûlée contains cream and egg yolks.",
  },
  {
    term: "ramen",
    possibleDiets: ["Contains Gluten"],
    warning: "Ramen noodles are wheat-based; broth may also contain soy.",
  },
  {
    term: "chimichanga",
    possibleDiets: ["Contains Gluten"],
    warning: "Chimichangas are fried in flour tortillas and contain gluten.",
  },
  {
    term: "enchilada",
    possibleDiets: ["Contains Gluten", "Contains Dairy"],
    warning: "Enchiladas use flour or corn tortillas and often contain cheese; verify recipe.",
  },
  {
    term: "quesadilla",
    possibleDiets: ["Contains Gluten", "Contains Dairy"],
    warning: "Quesadillas use flour tortillas and cheese.",
  },
  {
    term: "burrito",
    possibleDiets: ["Contains Gluten"],
    warning: "Burritos are wrapped in flour tortillas and contain gluten.",
  },
  {
    term: "fried chicken",
    possibleDiets: ["Contains Gluten", "Contains Eggs"],
    warning: "Fried chicken is typically coated in wheat flour and egg wash.",
  },
  {
    term: "beurre blanc",
    possibleDiets: ["Contains Dairy"],
    warning: "Beurre blanc is a butter-based sauce and contains dairy.",
  },
  {
    term: "vol au vent",
    possibleDiets: ["Contains Gluten", "Contains Dairy"],
    warning: "Vol-au-vent shells are made from puff pastry containing wheat and butter.",
  },
  {
    term: "borek",
    possibleDiets: ["Contains Gluten", "Contains Dairy"],
    warning: "Börek uses phyllo dough and often contains cheese; contains gluten and dairy.",
  },
  {
    term: "spanakopita",
    possibleDiets: ["Contains Gluten", "Contains Dairy", "Contains Eggs"],
    warning: "Spanakopita uses phyllo dough and contains feta, egg, gluten, and dairy.",
  },
];

const DIRECT_TAG_RULES: Array<{
  terms: string[];
  diets: string[];
  note: string;
}> = [
  {
    terms: ["gluten free", "gf"],
    diets: [],
    note:
      "Free-from claims require recipe-level verification and are not auto-applied by Chef Bot.",
  },
  {
    terms: ["vegan", "vegetarian", "dairy free", "df"],
    diets: [],
    note:
      "Free-from and lifestyle claims require verification and are not auto-applied by Chef Bot.",
  },
];

/**
 * Common banquet dish names and ingredient words the ingredient database
 * doesn't cover. `contains` is certain from the word itself (cavatelli is
 * pasta; hummus is made with tahini) and is suggested like a database match.
 * `possible` depends on the kitchen's recipe (meatballs, Caesar, Szechuan),
 * so it's shown for staff to confirm and never applied automatically.
 * `unless` skips a term in a phrase that changes it ("crab cake", "lettuce wrap").
 */
const DISH_KNOWLEDGE: Array<{
  terms: string[];
  contains?: string[];
  possible?: string[];
  unless?: string[];
  note: string;
}> = [
  // Pasta and noodles: wheat.
  {
    terms: ["cavatelli", "tortellini", "tortelloni", "campanelle", "bucatini", "fusilli", "gemelli", "cavatappi", "macaroni", "pipe rigate", "mezze rigatoni", "manicotti", "cannelloni", "stuffed shells", "lo mein", "chow mein", "pad see ew"],
    contains: ["Contains Gluten"],
    note: "Pasta and wheat noodles contain gluten.",
  },
  { terms: ["mac and cheese", "macaroni and cheese"], contains: ["Contains Gluten", "Contains Dairy"], note: "Mac and cheese: pasta and cheese." },
  // Breads and doughs: wheat.
  {
    terms: ["roll", "dinner roll", "biscuit", "breadstick", "crostini", "flatbread", "baguette", "sourdough", "ciabatta", "bun", "slider", "panini", "sandwich", "sub", "hoagie", "wrap", "empanada", "pretzel bun", "croissant", "english muffin", "bao"],
    contains: ["Contains Gluten"],
    unless: ["lettuce wrap", "sushi roll", "california roll", "lettuce cup"],
    note: "Breads, buns, rolls and wraps contain wheat gluten.",
  },
  { terms: ["egg roll"], contains: ["Contains Gluten", "Contains Eggs", "Contains Soy"], note: "Egg rolls: wheat wrapper, egg, and usually soy sauce." },
  { terms: ["fried rice"], contains: ["Contains Soy", "Contains Eggs"], possible: ["Contains Gluten"], note: "Fried rice is made with soy sauce and egg; soy sauce usually contains wheat." },
  // Baked desserts.
  {
    terms: ["cake", "cupcake", "pound cake", "layer cake", "coffee cake", "churro", "tres leches", "chiffon", "petit four", "petit fours", "madeleine", "cobbler", "crumble", "scone", "doughnut", "donut", "beignet", "cinnamon roll"],
    contains: ["Contains Gluten", "Contains Dairy", "Contains Eggs"],
    unless: ["crab cake", "fish cake", "salmon cake", "potato cake", "rice cake", "corn cake", "flourless", "pancake"],
    note: "Cakes and baked desserts are made with flour, butter or milk, and eggs.",
  },
  { terms: ["flourless chocolate cake", "flourless cake"], contains: ["Contains Dairy", "Contains Eggs"], note: "Flourless chocolate cake: eggs, butter and chocolate." },
  { terms: ["pie", "tartlet", "galette", "fruit tart", "lemon tart", "apple tart", "pear tart", "chocolate tart", "custard tart", "mini tarts"], contains: ["Contains Gluten", "Contains Dairy"], unless: ["shepherd s pie", "cottage pie"], note: "Pie and tart crusts are made with flour and butter." },
  { terms: ["shepherd s pie", "cottage pie"], contains: ["Contains Dairy"], possible: ["Contains Gluten"], note: "Shepherd's pie: buttery mashed potato topping; the gravy is often thickened with flour." },
  { terms: ["biscotti"], contains: ["Contains Gluten", "Contains Eggs"], possible: ["Contains Nuts"], note: "Biscotti: flour and egg, often almonds." },
  { terms: ["baklava"], contains: ["Contains Gluten", "Contains Nuts", "Contains Dairy"], note: "Baklava: phyllo, nuts and butter." },
  { terms: ["macaron", "macarons"], contains: ["Contains Nuts", "Contains Eggs"], note: "Macarons: almond flour and egg whites." },
  { terms: ["mousse", "pudding", "parfait", "chantilly", "whipped topping"], contains: ["Contains Dairy"], note: "Mousse, pudding, parfait and Chantilly cream are dairy-based." },
  // Fish.
  {
    terms: ["fish", "catch of the day", "arctic char", "grouper", "pollock", "fish tacos", "fish and chips", "lox", "whitefish", "bronzino", "mahi", "barramundi", "hake"],
    contains: ["Contains Fish"],
    unless: ["fish free", "swordfish", "monkfish", "fish sauce"],
    note: "Contains fish.",
  },
  // Sesame and Mediterranean dips.
  { terms: ["hummus", "baba ghanoush", "baba ganoush", "sesame"], contains: ["Contains Sesame"], unless: ["sesame free"], note: "Hummus and baba ghanoush are made with tahini (sesame)." },
  { terms: ["tzatziki", "raita"], contains: ["Contains Dairy"], note: "Tzatziki and raita are yogurt-based." },
  { terms: ["falafel"], possible: ["Contains Gluten", "Contains Sesame"], note: "Falafel is often bound with flour and served with tahini." },
  // Dairy-forward sides and cheeses.
  {
    terms: ["mashed potatoes", "whipped potatoes", "potato puree", "au gratin", "gratin", "scalloped potatoes", "creamed spinach", "creamed corn", "buttermilk", "cheddar", "cotija", "queso", "paneer", "ghee", "quesadilla"],
    contains: ["Contains Dairy"],
    note: "Made with butter, cream, milk or cheese.",
  },
  { terms: ["quesadilla"], contains: ["Contains Gluten"], note: "Quesadillas use flour tortillas." },
  { terms: ["ranch"], contains: ["Contains Dairy", "Contains Eggs"], note: "Ranch dressing: buttermilk and mayonnaise." },
  // Classic preparations.
  { terms: ["francaise"], contains: ["Contains Gluten", "Contains Eggs", "Contains Dairy"], note: "Française: dredged in flour and egg, finished with butter." },
  { terms: ["breaded", "battered"], contains: ["Contains Gluten"], possible: ["Contains Eggs"], note: "Breaded and battered foods contain wheat; the coating usually uses egg." },
  { terms: ["piccata", "marsala"], contains: ["Contains Dairy"], possible: ["Contains Gluten"], note: "Piccata and Marsala sauces are finished with butter; the protein is usually dredged in flour." },
  { terms: ["parmigiana", "parm"], contains: ["Contains Gluten", "Contains Dairy"], possible: ["Contains Eggs"], note: "Parmigiana: breaded, topped with mozzarella and parmesan." },
  { terms: ["fried chicken", "chicken tenders", "chicken fingers", "nuggets"], contains: ["Contains Gluten"], possible: ["Contains Eggs", "Contains Dairy"], note: "Fried chicken is coated in flour, often with egg or buttermilk." },
  { terms: ["meatball", "meatballs"], possible: ["Contains Gluten", "Contains Eggs", "Contains Dairy"], note: "Meatballs are usually bound with breadcrumbs, egg and parmesan." },
  { terms: ["meatloaf"], possible: ["Contains Gluten", "Contains Eggs"], note: "Meatloaf is usually bound with breadcrumbs and egg." },
  { terms: ["caesar"], possible: ["Contains Eggs", "Contains Fish", "Contains Dairy", "Contains Gluten"], note: "A classic Caesar has egg and anchovy in the dressing, parmesan, and croutons." },
  { terms: ["risotto"], possible: ["Contains Dairy"], note: "Risotto is usually finished with butter and parmesan." },
  { terms: ["polenta", "grits"], possible: ["Contains Dairy"], note: "Creamy polenta and grits are often finished with butter, cream or cheese." },
  { terms: ["chowder", "bisque"], contains: ["Contains Dairy"], possible: ["Contains Shellfish", "Contains Gluten"], note: "Chowders and bisques are cream-based and often made with shellfish and a flour roux." },
  { terms: ["gumbo", "pot pie"], contains: ["Contains Gluten"], possible: ["Contains Shellfish", "Contains Dairy"], note: "Made with a flour roux or pastry crust." },
  { terms: ["enchilada", "enchiladas", "nachos"], contains: ["Contains Dairy"], possible: ["Contains Gluten"], note: "Usually topped with cheese; tortillas may be flour." },
  { terms: ["coleslaw", "cole slaw", "potato salad", "egg salad", "tuna salad", "chicken salad"], possible: ["Contains Eggs"], note: "Usually dressed with mayonnaise (egg)." },
  { terms: ["crab cake", "crab cakes"], contains: ["Contains Gluten"], possible: ["Contains Eggs"], note: "Crab cakes are bound with breadcrumbs, usually with egg or mayonnaise." },
  // Asian dishes and sauces.
  { terms: ["szechuan", "sichuan", "kung pao", "general tso", "orange chicken", "sesame chicken", "stir fry", "sweet and sour", "lo mein sauce", "chinese"], possible: ["Contains Soy", "Contains Gluten"], note: "These sauces are usually made with soy sauce (soy and wheat)." },
  { terms: ["kung pao"], possible: ["Contains Nuts"], note: "Kung pao is made with peanuts." },
  { terms: ["pad thai"], possible: ["Contains Nuts", "Contains Eggs", "Contains Fish", "Contains Soy"], note: "Pad thai usually has peanuts, egg, fish sauce and soy." },
  { terms: ["sushi", "sashimi", "poke"], possible: ["Contains Fish", "Contains Soy", "Contains Sesame"], note: "Usually raw fish, with soy sauce and sesame." },
  { terms: ["ceviche"], possible: ["Contains Fish", "Contains Shellfish"], note: "Ceviche is made with raw fish or shellfish." },
  { terms: ["paella"], possible: ["Contains Shellfish", "Contains Fish"], note: "Paella usually includes shellfish and fish." },
  { terms: ["soy"], contains: ["Contains Soy"], unless: ["soy free"], note: "Contains soy." },
  // Breakfast.
  { terms: ["granola"], possible: ["Contains Gluten", "Contains Nuts"], note: "Granola is usually made with oats (often wheat-contaminated) and nuts." },
  { terms: ["scrambled eggs", "omelet station", "eggs any style", "egg white"], contains: ["Contains Eggs"], note: "Contains egg." },
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[|/+]/g, " ")
    .replace(/-/g, " ")
    .replace(/[()]/g, " ")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function singularize(word: string): string {
  const value = normalizeText(word);

  if (value.endsWith("ies") && value.length > 3) {
    return value.slice(0, -3) + "y";
  }

  if (value.endsWith("es") && value.length > 3) {
    return value.slice(0, -2);
  }

  if (value.endsWith("s") && value.length > 2) {
    return value.slice(0, -1);
  }

  return value;
}

function uniq(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(" ")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => singularize(part));
}

function splitIngredientChunks(value: string): string[] {
  if (!value.trim()) return [];

  const normalized = value
    .replace(/[|]/g, ",")
    .replace(/[+]/g, ",")
    .replace(/[;]/g, ",")
    .replace(/[\/]/g, ",")
    .replace(/\s+-\s+/g, ",")
    .replace(/\s+\band\b\s+/gi, ",")
    .split(",");

  return normalized
    .map((part) => normalizeText(part))
    .filter(Boolean);
}

/**
 * Whole-word phrase match on normalized text, so a rule only fires on whole
 * words: "flan" must not match inside "flank steak", "egg" inside "eggplant"
 * or "veggie", or "toast" inside "toasted seeds".
 */
function hasWordPhrase(haystack: string, phrase: string): boolean {
  return ` ${haystack} `.includes(` ${phrase} `);
}

function containsPhrase(haystack: string, needle: string): boolean {
  const h = normalizeText(haystack);
  const n = normalizeText(needle);

  if (!h || !n) return false;
  if (hasWordPhrase(h, n)) return true;

  const hTokens = tokenize(h);
  const nTokens = tokenize(n);

  if (!nTokens.length) return false;

  return nTokens.every((token) => hTokens.includes(token));
}

function scoreRuleMatch(
  rule: IngredientRuleRecord,
  searchText: string,
  chunks: string[]
) {
  const normalizedRule = normalizeText(rule.normalizedName);
  if (!normalizedRule) return 0;

  const normalizedSearch = normalizeText(searchText);
  const ruleTokens = tokenize(normalizedRule);

  if (!ruleTokens.length) return 0;

  const normalizedChunks = chunks.map((chunk) => normalizeText(chunk));

  // strongest: exact chunk match
  if (normalizedChunks.some((chunk) => chunk === normalizedRule)) {
    return 5;
  }

  // very strong: whole phrase appears inside a chunk
  if (normalizedChunks.some((chunk) => hasWordPhrase(chunk, normalizedRule))) {
    return 4;
  }

  // strong: all tokens from the rule appear in a single chunk
  if (
    normalizedChunks.some((chunk) => {
      const chunkTokens = tokenize(chunk);
      return ruleTokens.every((token) => chunkTokens.includes(token));
    })
  ) {
    return 3;
  }

  // medium: phrase appears anywhere in full text
  if (hasWordPhrase(normalizedSearch, normalizedRule)) {
    return 2;
  }

  // weaker: all rule tokens appear somewhere in the full text
  {
    const searchTokens = tokenize(normalizedSearch);
    if (ruleTokens.every((token) => searchTokens.includes(token))) {
      return 1;
    }
  }

  return 0;
}

function dietsFromRule(rule: IngredientRuleRecord) {
  const suggested: string[] = [];

  if (rule.containsGluten) suggested.push("Contains Gluten");
  if (rule.containsDairy) suggested.push("Contains Dairy");
  if (rule.containsEgg) suggested.push("Contains Eggs");
  if (rule.containsSoy) suggested.push("Contains Soy");
  if (rule.containsNuts) suggested.push("Contains Nuts");
  if (rule.containsShellfish) suggested.push("Contains Shellfish");
  if (rule.containsSesame) suggested.push("Contains Sesame");
  if (rule.containsFish) suggested.push("Contains Fish");

  return suggested;
}

function getConfidenceFromSignals(params: {
  matchedCount: number;
  suggestedCount: number;
  possibleCount: number;
  strongestMatchScore: number;
  hasDescription: boolean;
  usedExternalData: boolean;
}): "low" | "medium" | "high" {
  const {
    matchedCount,
    suggestedCount,
    possibleCount,
    strongestMatchScore,
    hasDescription,
    usedExternalData,
  } = params;

  if (
    hasDescription &&
    matchedCount >= 2 &&
    suggestedCount >= 1 &&
    strongestMatchScore >= 3 &&
    !usedExternalData
  ) {
    return "high";
  }

  if (
    matchedCount >= 1 ||
    suggestedCount >= 1 ||
    possibleCount >= 1 ||
    usedExternalData
  ) {
    return "medium";
  }

  return "low";
}

function extractIngredientKeywords(text: string): string[] {
  const normalized = normalizeText(text);

  if (!normalized) return [];

  return uniq([
    ...splitIngredientChunks(normalized),
    ...normalized.split(" ").filter((token) => token.length > 2),
  ]);
}

async function fetchFoodDataCentralIngredients(
  query: string
): Promise<{ ingredientsText: string; sourceNote: string } | null> {
  const apiKey = process.env.FOODDATA_CENTRAL_API_KEY;

  if (!apiKey) {
    return null;
  }

  const searchUrl = new URL(
    "https://api.nal.usda.gov/fdc/v1/foods/search"
  );
  searchUrl.searchParams.set("api_key", apiKey);

  const response = await fetch(searchUrl.toString(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      pageSize: 3,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as FoodDataCentralSearchResponse;
  const foods = Array.isArray(data.foods) ? data.foods : [];

  for (const food of foods) {
    const ingredientsText =
      food.ingredients?.trim() ||
      food.additionalDescriptions?.ingredients?.trim() ||
      "";

    if (ingredientsText) {
      return {
        ingredientsText,
        sourceNote: `External ingredient enrichment used from USDA FoodData Central for "${food.description || query}".`,
      };
    }
  }

  return null;
}

async function runLocalRuleAnalysis(params: {
  foodName: string;
  description: string;
  rules: IngredientRuleRecord[];
}) {
  const { foodName, description, rules } = params;

  const searchText = normalizeText([foodName, description].filter(Boolean).join(" "));
  const descriptionText = normalizeText(description);
  const foodNameText = normalizeText(foodName);

  const descriptionChunks = splitIngredientChunks(description);
  const combinedChunks = uniq([
    ...descriptionChunks,
    ...splitIngredientChunks(foodName),
    searchText,
  ]);

  const scoredMatches = rules
    .map((rule) => ({
      rule,
      score: scoreRuleMatch(rule, searchText, combinedChunks),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const strongestMatchScore = scoredMatches[0]?.score ?? 0;

  const matchedRules = uniq(
    scoredMatches.map((entry) => entry.rule.normalizedName)
  ).map((normalizedName) =>
    scoredMatches.find((entry) => entry.rule.normalizedName === normalizedName)!.rule
  );

  const matchedIngredients = uniq(
    matchedRules.map((rule) => rule.ingredientName)
  );

  const suggestedDiets = uniq(
    matchedRules.flatMap((rule) => dietsFromRule(rule))
  );

  const possibleDiets: string[] = [];
  const cannotVerify: string[] = [];
  const reasoningParts: string[] = [];
  const warningParts: string[] = [];

  // Build concise "ingredient → tag1, tag2" lines, grouped by tag so duplicates collapse
  const tagToIngredients = new Map<string, string[]>();
  for (const rule of matchedRules) {
    const tags = dietsFromRule(rule);
    for (const tag of tags) {
      if (!tagToIngredients.has(tag)) tagToIngredients.set(tag, []);
      const name = rule.ingredientName.charAt(0).toUpperCase() + rule.ingredientName.slice(1);
      if (!tagToIngredients.get(tag)!.includes(name)) {
        tagToIngredients.get(tag)!.push(name);
      }
    }
  }
  for (const [tag, ingredients] of tagToIngredients) {
    reasoningParts.push(`${tag}: ${ingredients.join(", ")}`);
  }

  for (const rule of POSSIBLE_NAME_ONLY_RULES) {
    if (containsPhrase(foodNameText, rule.term)) {
      possibleDiets.push(...rule.possibleDiets);
      warningParts.push(rule.warning);
    }
  }

  for (const directRule of DIRECT_TAG_RULES) {
    if (
      directRule.terms.some((term) =>
        containsPhrase(searchText, term)
      )
    ) {
      warningParts.push(directRule.note);
    }
  }

  if (!description) {
    cannotVerify.push(
      "Cannot verify complete allergen profile without ingredient details."
    );
    warningParts.push(
      "Ingredient line is blank. Chef Bot can only make limited suggestions from the dish name."
    );
  }

  if (description && matchedIngredients.length === 0) {
    warningParts.push(
      "No known ingredient rules matched the provided description."
    );
  }

  if (description && matchedIngredients.length > 0 && suggestedDiets.length === 0) {
    warningParts.push(
      "Some ingredients were recognized, but they do not currently map to tracked contains-tags."
    );
  }

  // Smart phrase boosts — high-confidence compound ingredient patterns
  const phraseBoosts: Array<{
    phrase: string;
    diets: string[];
    reasoning: string;
    cannotVerify?: string;
  }> = [
    {
      phrase: "flour tortilla",
      diets: ["Contains Gluten"],
      reasoning: "Flour tortilla: contains wheat gluten.",
    },
    {
      phrase: "mozzarella cheese",
      diets: ["Contains Dairy"],
      reasoning: "Mozzarella cheese: contains dairy.",
    },
    {
      phrase: "beurre blanc",
      diets: ["Contains Dairy"],
      reasoning: "Beurre blanc: butter-based sauce, contains dairy.",
    },
    {
      phrase: "cream sauce",
      diets: ["Contains Dairy"],
      reasoning: "Cream sauce: contains dairy.",
    },
    {
      phrase: "cheese sauce",
      diets: ["Contains Dairy"],
      reasoning: "Cheese sauce: contains dairy.",
    },
    {
      phrase: "egg wash",
      diets: ["Contains Eggs"],
      reasoning: "Egg wash: contains egg.",
    },
    {
      phrase: "egg noodle",
      diets: ["Contains Gluten", "Contains Eggs"],
      reasoning: "Egg noodles: contain wheat and egg.",
    },
    {
      phrase: "peanut sauce",
      diets: ["Contains Nuts"],
      reasoning: "Peanut sauce: contains peanuts.",
    },
    {
      phrase: "fish sauce",
      diets: ["Contains Fish"],
      reasoning: "Fish sauce: contains fish allergen.",
    },
    {
      phrase: "anchovy paste",
      diets: ["Contains Fish"],
      reasoning: "Anchovy paste: contains fish allergen.",
    },
    {
      phrase: "caesar dressing",
      diets: ["Contains Eggs", "Contains Fish"],
      reasoning: "Caesar dressing: traditionally contains egg and anchovy.",
    },
    {
      phrase: "bread crumb",
      diets: ["Contains Gluten"],
      reasoning: "Breadcrumbs: contain wheat gluten.",
    },
    {
      phrase: "soy glaze",
      diets: ["Contains Soy", "Contains Gluten"],
      reasoning: "Soy glaze: contains soy sauce and typically wheat.",
    },
    {
      phrase: "miso butter",
      diets: ["Contains Soy", "Contains Dairy"],
      reasoning: "Miso butter: contains soy (miso) and dairy (butter).",
    },
    {
      phrase: "corn tortilla",
      diets: [],
      reasoning: "",
      cannotVerify:
        "Corn tortilla may still require brand/recipe verification for gluten-free claims.",
    },
  ];

  for (const boost of phraseBoosts) {
    if (containsPhrase(searchText, boost.phrase)) {
      for (const diet of boost.diets) {
        if (!suggestedDiets.includes(diet)) {
          suggestedDiets.push(diet);
        }
      }
      if (boost.reasoning) {
        reasoningParts.push(boost.reasoning);
      }
      if (boost.cannotVerify) {
        cannotVerify.push(boost.cannotVerify);
      }
    }
  }

  // Dish knowledge: common banquet dishes the ingredient database doesn't cover.
  for (const entry of DISH_KNOWLEDGE) {
    const hit = entry.terms.some((term) => containsPhrase(searchText, term));
    const excluded = (entry.unless ?? []).some((phrase) => containsPhrase(searchText, phrase));
    if (!hit || excluded) continue;

    for (const diet of entry.contains ?? []) {
      if (!suggestedDiets.includes(diet)) suggestedDiets.push(diet);
    }
    if (entry.contains?.length) reasoningParts.push(entry.note);
    if (entry.possible?.length) {
      possibleDiets.push(...entry.possible);
      if (!entry.contains?.length) warningParts.push(`${entry.note} Confirm with the recipe.`);
    }
  }

  return {
    matchedIngredients: uniq(matchedIngredients),
    suggestedDiets: uniq(suggestedDiets),
    possibleDiets: uniq(possibleDiets),
    cannotVerify: uniq(cannotVerify),
    reasoningParts: uniq(reasoningParts),
    warningParts: uniq(warningParts),
    strongestMatchScore,
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as AnalyzeRequest;

    const foodName = typeof body.foodName === "string" ? body.foodName.trim() : "";
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    const sheetId = typeof body.sheetId === "string" ? body.sheetId : undefined;
    const labelItemId =
      typeof body.labelItemId === "string" ? body.labelItemId : undefined;

    if (!foodName && !description) {
      return NextResponse.json<AnalyzeResponse>(
        {
          success: false,
          error: "Food name or description is required.",
        },
        { status: 400 }
      );
    }

    const { prisma } = await import("@/lib/prisma");

    const rules = (await prisma.ingredientRule.findMany({
      orderBy: { ingredientName: "asc" },
    })) as unknown as IngredientRuleRecord[];

    let analysis = await runLocalRuleAnalysis({
      foodName,
      description,
      rules,
    });

    let usedExternalData = false;
    let externalSourceNote = "";

    const weakLocalSignal =
      analysis.matchedIngredients.length === 0 ||
      (analysis.suggestedDiets.length === 0 && Boolean(description));

    if (weakLocalSignal) {
      const enrichmentQuery = description || foodName;
      const external = await fetchFoodDataCentralIngredients(enrichmentQuery);

      if (external?.ingredientsText) {
        usedExternalData = true;
        externalSourceNote = external.sourceNote;

        const enrichedDescription = description
          ? `${description}, ${external.ingredientsText}`
          : external.ingredientsText;

        analysis = await runLocalRuleAnalysis({
          foodName,
          description: enrichedDescription,
          rules,
        });

        analysis.warningParts.push(
          "Chef Bot used an external ingredient reference to enrich this analysis. Review before relying on it."
        );
      }
    }

    const uniqueSuggestedDiets = uniq(analysis.suggestedDiets);
    const uniquePossibleDiets = uniq(
      analysis.possibleDiets.filter((diet) => !uniqueSuggestedDiets.includes(diet))
    );
    const uniqueCannotVerify = uniq(analysis.cannotVerify);

    const confidence = getConfidenceFromSignals({
      matchedCount: analysis.matchedIngredients.length,
      suggestedCount: uniqueSuggestedDiets.length,
      possibleCount: uniquePossibleDiets.length,
      strongestMatchScore: analysis.strongestMatchScore,
      hasDescription: Boolean(description),
      usedExternalData,
    });

    const reasoning = uniq([
      ...analysis.reasoningParts,
      externalSourceNote,
    ]).filter(Boolean).join("\n") ||
      "No strong ingredient matches were found in the dietary database.";

    const warnings =
      uniq(analysis.warningParts).filter(Boolean).join(" ") || "";

    let analysisId: string | undefined;

    if (sheetId) {
      const saved = await prisma.dishAnalysis.create({
        data: {
          sheetId,
          labelItemId: labelItemId ?? null,
          foodName: foodName || null,
          description: description || null,
          matchedIngredients: analysis.matchedIngredients,
          suggestedDiets: uniqueSuggestedDiets,
          possibleDiets: uniquePossibleDiets,
          cannotVerify: uniqueCannotVerify,
          confidence,
          reasoning,
          warnings: warnings || null,
          status: "suggested",
        },
      });

      analysisId = saved.id;
    }

    return NextResponse.json<AnalyzeResponse>({
      success: true,
      matchedIngredients: analysis.matchedIngredients,
      suggestedDiets: uniqueSuggestedDiets,
      possibleDiets: uniquePossibleDiets,
      cannotVerify: uniqueCannotVerify,
      confidence,
      reasoning,
      warnings,
      analysisId,
    });
  } catch (error) {
    console.error("Chef Bot analyze failed:", error);

    return NextResponse.json<AnalyzeResponse>(
      {
        success: false,
        error: "Chef Bot analysis failed. Please try again.",
      },
      { status: 500 }
    );
  }
}