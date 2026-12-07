// src/config.ts
import { existsSync as existsSync2, mkdirSync, readFileSync as readFileSync2, renameSync, writeFileSync } from "node:fs";
import { homedir as homedir2 } from "node:os";
import { dirname, join as join2 } from "node:path";

// ../ste/src/check.ts
var DETERMINER = /^(the|a|an|this|that|these|those|each|all|your|its|their|our|of|no|one|any)$/i;
function rejection(lex, word, previous) {
  const forms = stems(word.toLowerCase());
  const base = forms.find((s) => lex.rejected.has(s));
  if (!base || forms.some((s) => lex.approved.has(s))) return null;
  const entry = lex.rejected.get(base);
  const nounUse = previous !== void 0 && DETERMINER.test(previous) && !entry.pos.includes("n");
  return nounUse ? null : entry.alt;
}
function stems(word) {
  const out = [word];
  for (const [suffix, add] of [["ies", "y"], ["es", ""], ["s", ""], ["ed", ""], ["ed", "e"], ["d", ""], ["ing", ""], ["ing", "e"], ["ly", ""]]) {
    if (word.length > suffix.length + 2 && word.endsWith(suffix)) out.push(word.slice(0, -suffix.length) + add);
  }
  return out;
}

// ../ste/src/dictionary.ts
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// ../ste/src/ste-dictionary.json
var ste_dictionary_default = { source: "ASD-STE100 Issue 9", approved: ["a", "able", "about", "above", "abrasive", "absorb", "absorbed", "absorbs", "accept", "accepted", "accepts", "access", "accident", "accidental", "accidentally", "accurate", "accurately", "across", "activate", "active", "adapt", "adapted", "adapts", "add", "added", "adds", "adjacent", "adjacent to", "adjust", "adjustable", "adjusted", "adjustment", "adjusts", "aft", "aft of", "after", "again", "against", "agent", "agree", "agreed", "agrees", "aid", "airborne", "airflow", "align", "aligned", "aligns", "all", "almost", "along", "also", "alternative", "although", "always", "an", "analog", "and", "angular", "apart", "applicable", "applied", "applies", "apply", "approval", "approved", "approximate", "approximately", "are", "area", "arm", "armed", "arms", "around", "arrow", "as", "as...as", "assemble", "assembled", "assembles", "assembly", "at", "ate", "attach", "attached", "attaches", "authority", "automatic", "automatically", "auxiliary", "available", "away from", "axial", "axially", "back", "bad", "balance", "balanced", "balances", "bare", "basic", "be", "became", "because", "because of", "become", "becomes", "before", "behind", "below", "bend", "bends", "bent", "between", "bled", "bleed", "bleeds", "blew", "blockage", "blocked", "blow", "blown", "blows", "blunt", "bond", "bonded", "bonds", "bottom", "break", "breaks", "breathe", "breathed", "breathes", "bright", "brightly", "broke", "broken", "bubble", "burn", "burned", "burns", "but", "by", "bypass", "bypassed", "bypasses", "calculate", "calculated", "calculates", "calibrate", "calibrated", "calibrates", "calibration", "came", "cameon", "can", "cancel", "canceled", "cancels", "cannot", "capacity", "careful", "carefully", "catch", "catches", "caught", "cause", "caused", "causes", "change", "changed", "changes", "charge", "charged", "charges", "check", "chemical", "chemically", "circular", "clean", "cleaned", "cleans", "clear", "clearance", "clearly", "click", "clockwise", "clogged", "close", "closed", "closes", "code", "coil", "cold", "collect", "collected", "collects", "color", "come", "come on", "comes", "comeson", "communication", "compare", "compared", "compares", "compatible", "complete", "completed", "completes", "component", "compress", "compressed", "compresses", "concentration", "concentric", "condensation", "condition", "connect", "connected", "connection", "connects", "constant", "constantly", "contact", "contain", "contained", "container", "contains", "contamination", "contents", "continue", "continued", "continues", "continuous", "continuously", "contour", "control", "controlled", "controls", "cool", "copy", "corner", "correct", "corrected", "correction", "correctly", "corrects", "could", "count", "counted", "counts", "curve", "cut", "cuts", "cycle", "damage", "damaged", "dangerous", "data", "date", "de-energize", "de-energized", "de-energizes", "deactivate", "decision", "decrease", "decreased", "decreases", "dedicated", "deep", "defective", "deflate", "deflated", "deflates", "defuel", "defueled", "defuels", "deploy", "deployed", "deploys", "depth", "deterioration", "device", "diagonally", "did", "difference", "different", "differently", "digital", "digitally", "dim", "dimension", "dimly", "direction", "directly", "dirty", "disarm", "disarmed", "disarms", "disassemble", "disassembled", "disassembles", "discard", "discarded", "discards", "disconnect", "disconnected", "disconnects", "disengage", "disengaged", "disengages", "display", "distance", "divide", "divided", "divides", "do", "does", "done", "down", "downstream", "drain", "drained", "drains", "drank", "dried", "dries", "drink", "drinks", "drop", "dry", "during", "each", "each other", "easily", "easy", "eat", "eats", "edge", "effect", "eject", "ejected", "ejects", "electric", "electrical", "electrically", "electronic", "electronically", "emergency", "empty", "end", "energize", "energized", "energizes", "engage", "engaged", "engages", "entrance", "entry", "equal", "equally", "equipment", "equivalent", "erase", "erased", "erases", "error", "estimate", "examine", "examined", "examines", "example", "exhaust", "exit", "expand", "expanded", "expands", "expired", "explosion", "explosive", "extend", "extended", "extends", "extension", "external", "externally", "extinguish", "extinguished", "extinguishes", "face", "fact", "fall", "fallen", "falls", "far", "fast", "feather", "feathered", "feathers", "feel", "feels", "fell", "felt", "fill", "filled", "fills", "filtered", "find", "finds", "finish", "fire", "fired", "fires", "first", "fit", "flame", "flammable", "flange", "flash", "flashed", "flashes", "flat", "flexible", "flight", "flow", "flowed", "flows", "fluid", "flush", "flushed", "flushes", "fold", "folded", "folds", "follow", "followed", "follows", "for", "forward", "forward of", "found", "free", "freely", "freeze", "freezes", "frequent", "frequently", "from", "front", "froze", "frozen", "full", "fully", "function", "gas", "gave", "general", "get", "gets", "give", "given", "gives", "glossy", "go", "go off", "goes", "goesoff", "good", "got", "gradually", "groove", "ground", "grounded", "grounds", "group", "had", "hang", "hangs", "hard", "has", "have", "head", "hear", "heard", "hears", "heat", "heavy", "height", "held", "help", "helped", "helps", "here", "high", "hit", "hits", "hold", "holds", "hole", "horizontal", "horizontally", "hot", "how", "hung", "hydraulic", "hydraulically", "identification", "identified", "identifies", "identify", "if", "ignore", "ignored", "ignores", "illuminate", "illuminated", "illuminates", "immediately", "important", "in", "in front of", "in progress", "inboard", "inboard of", "incident", "include", "included", "includes", "incorrect", "incorrectly", "increase", "increased", "increases", "increment", "independently", "indication", "inflate", "inflated", "inflates", "information", "initial", "initially", "injury", "inner", "input", "inspection", "install", "installation", "installed", "installs", "instruction", "instrument", "insulation", "intensity", "interchange", "interchanged", "interchanges", "interface", "intermittent", "intermittently", "internal", "internally", "interval", "into", "investigation", "irregular", "irregularly", "is", "isolate", "isolated", "isolates", "it", "item", "its", "joint", "keep", "keeps", "kept", "kill", "killed", "kills", "knew", "know", "known", "knows", "laminated", "lamination", "large", "last", "latch", "latched", "latches", "lateral", "laterally", "layer", "leak", "leakage", "left", "length", "less", "let", "lets", "level", "life", "lift", "lifted", "lifts", "light", "lighting", "lightly", "limit", "linear", "linearly", "liquid", "listen", "listened", "listens", "live", "local", "locally", "location", "lock", "locked", "locks", "long", "longitudinal", "longitudinally", "look", "looked", "looks", "loop", "loose", "loosely", "loosen", "loosened", "loosens", "low", "lower", "lowered", "lowers", "lubricate", "lubricated", "lubricates", "made", "madesure", "magnetic", "magnetically", "maintenance", "make", "make sure", "makes", "makessure", "malfunction", "mandatory", "manual", "manually", "many", "mark", "mass", "material", "mating", "maximum", "measure", "measured", "measures", "mechanical", "mechanically", "mechanism", "medical", "melt", "melted", "melts", "method", "middle", "minimum", "minus", "missing", "mix", "mixed", "mixes", "mixture", "mobile", "mode", "moderate", "moderately", "moist", "momentarily", "monitor", "monitored", "monitors", "moor", "moored", "moors", "more", "most", "movable", "move", "moved", "movement", "moves", "much", "multiplied", "multiplies", "multiply", "must", "name", "near", "necessary", "netic", "netically", "neutral", "new", "next", "no", "noise", "none", "nose", "not", "notch", "number", "obey", "obeyed", "obeys", "object", "occur", "occurs", "of", "off", "on", "one", "only", "onto", "open", "opened", "opening", "opens", "operate", "operated", "operates", "operation", "opposite", "optional", "or", "other", "out", "out of", "outboard", "outboard of", "outdoors", "outer", "output", "overboard", "overlap", "overridden", "override", "overrides", "overrode", "paint", "painted", "paints", "pair", "parallel", "park", "parked", "parks", "part", "particle", "paste", "patch", "performance", "period", "permanent", "permanently", "permitted", "perpendicular", "person", "personnel", "piece", "play", "plus", "pneumatic", "pneumatically", "point", "pointed", "points", "poisonous", "polish", "polished", "polishes", "position", "possible", "possibly", "precaution", "precision", "prepare", "prepared", "prepares", "pressurization", "pressurize", "pressurized", "pressurizes", "prevent", "prevented", "prevents", "previous", "previously", "primary", "problem", "procedure", "property", "proportion", "protection", "protective", "protrude", "pull", "pulled", "pulls", "push", "pushed", "pushes", "put", "put on", "puts", "putson", "quality", "quantity", "quickly", "radial", "radially", "radioactive", "random", "randomly", "range", "rate", "read", "reads", "rear", "rearward", "receive", "received", "receives", "recess", "recommend", "recommended", "recommends", "record", "recorded", "records", "recycle", "recycled", "recycles", "refer", "referred", "refers", "reflection", "refuel", "refueled", "refuels", "regular", "regularly", "reject", "rejected", "rejects", "related", "relation", "release", "released", "releases", "remaining", "removal", "remove", "removed", "removes", "repair", "repaired", "repairs", "replace", "replaced", "replacement", "replaces", "report", "resistant", "result", "retract", "retracted", "retraction", "retracts", "right", "rigid", "risk", "rough", "rounded", "routing", "row", "rub", "rubbed", "rubs", "safe", "safely", "safetied", "safeties", "safety", "same", "sample", "satisfactorily", "satisfactory", "saw", "schedule", "scheduled", "schedules", "seal", "sealed", "seals", "secondary", "see", "seen", "sees", "select", "selected", "selection", "selects", "semicircular", "send", "sends", "sense", "sensed", "senses", "sensitive", "sent", "separation", "sequence", "serration", "serviceable", "servicing", "set", "sets", "shake", "shaken", "shakes", "shape", "sharp", "sheet", "shiny", "shock", "shook", "short", "show", "showed", "shown", "shows", "side", "sign", "simulate", "simulated", "simulates", "since", "slope", "slot", "slow", "slowly", "small", "smell", "smelled", "smells", "smoke", "smoked", "smokes", "smooth", "smoothly", "soak", "soaked", "soaks", "soft", "solid", "solution", "some", "something", "sound", "source", "space", "spark", "speak", "speaks", "special", "specially", "specified", "speed", "spherical", "spill", "spilled", "spills", "spoke", "spoken", "spray", "stable", "standard", "start", "started", "starts", "stay", "stayed", "stays", "step", "stop", "stopped", "stops", "stow", "stowed", "stows", "straight", "strip", "stripe", "strong", "structural", "structurally", "structure", "subassembly", "subsequent", "subsequently", "subtract", "subtracted", "subtracts", "such", "sudden", "suddenly", "sufficient", "sufficiently", "sum", "supplied", "supplies", "supply", "sure", "surface", "swallow", "swallowed", "swallows", "symbol", "symmetrical", "symmetrically", "symptom", "synchronized", "system", "tacky", "tag", "tagged", "tags", "tap", "tapped", "taps", "task", "telescopic", "tell", "tells", "temporarily", "temporary", "tertiary", "test", "than", "that", "the", "their", "them", "then", "there", "these", "they", "thick", "thickness", "thin", "think", "thinks", "this", "those", "thought", "through", "thru", "thus", "tight", "tighten", "tightened", "tightens", "tightly", "tilt", "tilted", "tilts", "time", "to", "together", "told", "tolerance", "too", "tool", "top", "torily", "torque", "torqued", "torques", "tory", "total", "touch", "touched", "touches", "tow", "towed", "tows", "transmit", "transmits", "transmitted", "transparent", "travel", "tried", "tries", "try", "tune", "tuned", "tunes", "turn", "turned", "turns", "twist", "twisted", "twists", "type", "typical", "undemanded", "unfold", "unfolded", "unfolds", "unit", "unknown", "unless", "unlock", "unlocked", "unlocks", "unserviceable", "until", "unusual", "unusually", "unwanted", "unwind", "unwinds", "unwound", "up", "upstream", "upstream of", "use", "used", "uses", "usual", "usually", "value", "vertical", "vertically", "very", "vibration", "view", "visual", "visually", "voice", "volume", "wait", "waited", "waits", "walk", "walked", "walks", "want", "wanted", "wants", "warm", "was", "we", "weak", "wear", "wears", "weather", "weigh", "weighed", "weighs", "weight", "went", "wentoff", "were", "wet", "when", "where", "which", "while", "who", "wide", "width", "will", "wind", "winds", "wise", "with", "without", "wore", "work", "worn", "wound", "write", "writes", "written", "wrote", "yes", "you", "your"], rejected: { accuracy: { pos: ["n"], alt: ["precision"] }, main: { pos: ["adj"], alt: ["primary"] }, build: { pos: ["v", "n"], alt: ["assemble", "structure"] }, briskly: { pos: ["adv"], alt: ["quickly"] }, addition: { pos: ["n"], alt: ["add"] }, maintain: { pos: ["v"], alt: ["hold", "maintenance", "keep"] }, uncovered: { pos: ["v", "adj"], alt: [] }, already: { pos: ["adv"], alt: ["in progress"] }, manufacture: { pos: ["v"], alt: ["above"] }, abaft: { pos: ["prep"], alt: ["aft of"] }, abandon: { pos: ["v"], alt: ["go", "stop"] }, abate: { pos: ["v"], alt: ["decrease"] }, ability: { pos: ["n"], alt: ["can"] }, able: { pos: ["adj"], alt: ["can"] }, abnormal: { pos: ["adj"], alt: ["unusual", "incorrect"] }, abnormality: { pos: ["n"], alt: [] }, abrupt: { pos: ["adj"], alt: ["sudden", "suddenly"] }, absence: { pos: ["n"], alt: ["none", "not", "no"] }, absent: { pos: ["adj"], alt: ["missing", "no"] }, absolutely: { pos: ["adv"], alt: ["fully"] }, absorption: { pos: ["n"], alt: ["absorb"] }, abundant: { pos: ["adj"], alt: ["large"] }, abut: { pos: ["v"], alt: ["touch"] }, accelerate: { pos: ["v"], alt: ["increase", "faster"] }, acceptable: { pos: ["adj"], alt: ["permitted", "satisfactory", "serviceable"] }, acceptance: { pos: ["n"], alt: ["accept"] }, accessible: { pos: ["adj"], alt: ["access"] }, accommodate: { pos: ["v"], alt: ["let"] }, accomplish: { pos: ["v"], alt: ["do", "complete"] }, "according to": { pos: ["prep"], alt: ["refer"] }, "account for": { pos: ["v"], alt: ["make sure"] }, accumulate: { pos: ["v"], alt: ["collect"] }, accumulation: { pos: ["n"], alt: ["quantity", "collect"] }, achieve: { pos: ["v"], alt: ["get"] }, acquire: { pos: ["v"], alt: ["get"] }, acrid: { pos: ["adj"], alt: ["dangerous"] }, act: { pos: ["v"], alt: [] }, action: { pos: ["n"], alt: ["step", "procedure", "task"] }, activity: { pos: ["n"], alt: ["task", "procedure", "work"] }, actuate: { pos: ["v"], alt: ["start", "operate", "push"] }, actuation: { pos: ["n"], alt: ["operation"] }, additional: { pos: ["adj"], alt: ["more"] }, adequate: { pos: ["adj"], alt: ["sufficient"] }, adhere: { pos: ["v"], alt: ["bond", "obey"] }, adhesion: { pos: ["n"], alt: ["bond"] }, adjoining: { pos: ["adj"], alt: ["adjacent"] }, admit: { pos: ["v"], alt: ["let"] }, adopt: { pos: ["v"], alt: ["use"] }, advance: { pos: ["n", "v"], alt: ["forward", "set"] }, adverse: { pos: ["adj"], alt: ["bad"] }, advisable: { pos: ["adj"], alt: ["recommend"] }, advise: { pos: ["v"], alt: ["tell", "recommend"] }, affect: { pos: ["v"], alt: ["effect"] }, aggravate: { pos: ["v"], alt: ["increase"] }, agitate: { pos: ["v"], alt: ["shake"] }, agitation: { pos: ["n"], alt: ["shake"] }, ahead: { pos: ["adv"], alt: ["forward"] }, aid: { pos: ["v"], alt: ["help"] }, aim: { pos: ["v"], alt: ["point"] }, "air-dry": { pos: ["v"], alt: ["dry"] }, alert: { pos: ["v"], alt: ["tell"] }, alignment: { pos: ["n"], alt: ["align"] }, allocate: { pos: ["v"], alt: ["give"] }, allow: { pos: ["v"], alt: ["let"] }, allowable: { pos: ["adj"], alt: ["permitted", "approved"] }, alter: { pos: ["v"], alt: ["change"] }, alteration: { pos: ["n"], alt: ["change"] }, alternate: { pos: ["adj", "v"], alt: ["then"] }, alternately: { pos: ["adv"], alt: [] }, alternatively: { pos: ["adv"], alt: ["alternative"] }, amend: { pos: ["v"], alt: ["change"] }, amendment: { pos: ["n"], alt: ["change"] }, among: { pos: ["prep"], alt: ["in"] }, amount: { pos: ["n"], alt: ["quantity"] }, analyze: { pos: ["v"], alt: [] }, anchor: { pos: ["v"], alt: ["attach"] }, ancillary: { pos: ["adj"], alt: ["auxiliary", "secondary"] }, annotation: { pos: ["n"], alt: ["write", "record"] }, annunciate: { pos: ["v"], alt: ["show"] }, another: { pos: ["adj"], alt: ["different", "again"] }, anticlockwise: { pos: ["adv"], alt: ["counterclockwise"] }, any: { pos: ["adj", "pron"], alt: [] }, anytime: { pos: ["adv"], alt: ["when"] }, aperture: { pos: ["n"], alt: ["opening"] }, apparent: { pos: ["adj"], alt: ["see", "find"] }, appear: { pos: ["v"], alt: ["show", "view", "think", "possible"] }, application: { pos: ["n"], alt: ["apply"] }, appoint: { pos: ["v"], alt: ["tell"] }, approach: { pos: ["v"], alt: [] }, appropriate: { pos: ["adj"], alt: ["applicable"] }, approve: { pos: ["v"], alt: ["approval"] }, arise: { pos: ["v"], alt: ["occur", "cause"] }, arrange: { pos: ["v"], alt: ["put"] }, arrangement: { pos: ["n"], alt: ["prepare"] }, arrest: { pos: ["v"], alt: ["stop", "hold"] }, arrive: { pos: ["v"], alt: ["get"] }, article: { pos: ["n"], alt: ["object"] }, as: { pos: ["conj"], alt: ["because"] }, ascertain: { pos: ["v"], alt: ["make sure"] }, ask: { pos: ["v"], alt: ["tell", "speak"] }, assess: { pos: ["v"], alt: ["calculate", "estimate"] }, assessment: { pos: ["n"], alt: ["estimate", "calculate"] }, assign: { pos: ["v"], alt: ["give"] }, assist: { pos: ["v"], alt: ["help"] }, assistance: { pos: ["n"], alt: ["aid", "help"] }, associated: { pos: ["adj"], alt: ["correct", "related", "its", "their"] }, assume: { pos: ["v"], alt: ["think"] }, assure: { pos: ["v"], alt: ["make sure"] }, "as to": { pos: ["prep"], alt: ["about"] }, asymmetric: { pos: ["adj"], alt: [] }, attachment: { pos: ["n"], alt: ["attach"] }, attain: { pos: ["v"], alt: ["show", "be", "get"] }, attempt: { pos: ["n", "v"], alt: ["try"] }, attention: { pos: ["n"], alt: ["aid", "careful", "monitor"] }, audible: { pos: ["adj"], alt: ["listen"] }, augment: { pos: ["v"], alt: ["increase"] }, aurally: { pos: ["adv"], alt: ["listen", "hear"] }, authentic: { pos: ["adj"], alt: ["accurate"] }, authorized: { pos: ["adj"], alt: ["approved"] }, avert: { pos: ["v"], alt: ["prevent"] }, avoid: { pos: ["v"], alt: ["prevent"] }, aware: { pos: ["adj"], alt: ["know", "tell"] }, back: { pos: ["adj", "n"], alt: ["rear"] }, "back and forth": { pos: ["adv"], alt: ["direction"] }, "back off": { pos: ["v"], alt: ["loosen"] }, backup: { pos: ["n"], alt: ["emergency", "auxiliary"] }, backward: { pos: ["adv"], alt: ["rearward"] }, badly: { pos: ["adv"], alt: ["decrease"] }, bank: { pos: ["v"], alt: [] }, bared: { pos: ["adj"], alt: ["bare"] }, base: { pos: ["n", "v"], alt: ["bottom", "use"] }, begin: { pos: ["v"], alt: ["start"] }, beginning: { pos: ["n"], alt: ["start", "source"] }, below: { pos: ["adv"], alt: ["follow", "these"] }, beneath: { pos: ["prep"], alt: ["below"] }, beside: { pos: ["prep"], alt: [] }, beware: { pos: ["v"], alt: ["careful"] }, beyond: { pos: ["prep"], alt: [] }, big: { pos: ["adj"], alt: ["large"] }, bind: { pos: ["v"], alt: ["freely"] }, blank: { pos: ["v"], alt: ["seal"] }, blend: { pos: ["v"], alt: ["mix"] }, block: { pos: ["v"], alt: [] }, blot: { pos: ["v"], alt: ["dry"] }, blunted: { pos: ["adj"], alt: ["blunt"] }, bolt: { pos: ["v"], alt: ["attach"] }, both: { pos: ["adj"], alt: [] }, bottom: { pos: ["v"], alt: ["touch"] }, bounds: { pos: ["n"], alt: ["limit"] }, brace: { pos: ["v"], alt: ["hold", "strong"] }, branch: { pos: ["v"], alt: ["divide"] }, breadth: { pos: ["n"], alt: ["width"] }, break: { pos: ["n"], alt: ["stop"] }, breakdown: { pos: ["n"], alt: ["stop"] }, brilliance: { pos: ["n"], alt: ["intensity", "bright"] }, bring: { pos: ["v"], alt: ["move", "put"] }, broadcast: { pos: ["v"], alt: ["transmit"] }, brush: { pos: ["v"], alt: [] }, "brush on": { pos: ["v"], alt: [] }, bump: { pos: ["v"], alt: ["hit"] }, burst: { pos: ["v"], alt: ["break"] }, butt: { pos: ["v"], alt: ["touch"] }, "by means of": { pos: ["prep"], alt: ["with"] }, calculation: { pos: ["n"], alt: ["calculate"] }, call: { pos: ["v"], alt: ["tell"] }, cap: { pos: ["v"], alt: ["seal"] }, capability: { pos: ["n"], alt: ["function", "can"] }, capable: { pos: ["adj"], alt: ["approved", "can"] }, care: { pos: ["n"], alt: ["precaution", "careful", "carefully"] }, carry: { pos: ["v"], alt: ["transmit"] }, "carry out": { pos: ["v"], alt: ["do", "measure"] }, case: { pos: ["n"], alt: ["condition", "if"] }, categorize: { pos: ["v"], alt: [] }, caution: { pos: ["v"], alt: ["tell"] }, cautiously: { pos: ["adv"], alt: ["carefully"] }, cavity: { pos: ["n"], alt: ["hole", "space"] }, cease: { pos: ["v"], alt: ["stop"] }, center: { pos: ["v"], alt: [] }, centralize: { pos: ["v"], alt: [] }, certain: { pos: ["adj"], alt: ["sure", "some", "specified"] }, certify: { pos: ["v"], alt: ["write", "approval"] }, chafe: { pos: ["v"], alt: ["rub"] }, chafed: { pos: ["adj"], alt: ["worn", "risk", "accidentally"] }, channel: { pos: ["v"], alt: [] }, characteristic: { pos: ["n"], alt: ["property", "quality"] }, check: { pos: ["v"], alt: ["measure", "examine", "check"] }, chip: { pos: ["n", "v"], alt: ["particle", "damaged"] }, chock: { pos: ["v"], alt: [] }, choice: { pos: ["n"], alt: ["selection", "alternative"] }, choose: { pos: ["v"], alt: ["select", "alternative"] }, circa: { pos: ["prep"], alt: ["approximately"] }, circle: { pos: ["v"], alt: ["around"] }, circulate: { pos: ["v"], alt: ["supply"] }, clamp: { pos: ["v"], alt: ["attach", "put"] }, classification: { pos: ["n"], alt: [] }, cleanliness: { pos: ["n"], alt: ["clean"] }, clear: { pos: ["v"], alt: [] }, click: { pos: ["v"], alt: ["click"] }, clip: { pos: ["v"], alt: ["cut", "attach"] }, close: { pos: ["adj"], alt: ["near"] }, closely: { pos: ["adv"], alt: ["carefully"] }, "close to": { pos: ["adv"], alt: ["near"] }, coat: { pos: ["n", "v"], alt: ["layer"] }, coating: { pos: ["n"], alt: ["layer"] }, cock: { pos: ["v"], alt: ["set"] }, code: { pos: ["v"], alt: ["identify", "code"] }, coil: { pos: ["v"], alt: ["wind"] }, coincide: { pos: ["v"], alt: ["align"] }, coincident: { pos: ["adj"], alt: ["synchronized", "align"] }, collapse: { pos: ["v"], alt: ["close", "fall"] }, "color code": { pos: ["v"], alt: ["identify", "code"] }, colored: { pos: ["adj"], alt: ["color"] }, combine: { pos: ["v"], alt: ["mi x"] }, combustible: { pos: ["adj"], alt: ["flammable"] }, commence: { pos: ["v"], alt: ["start"] }, commencement: { pos: ["n"], alt: ["start"] }, common: { pos: ["adj"], alt: [] }, communicate: { pos: ["v"], alt: ["contact", "speak", "hear", "communication"] }, comparison: { pos: ["n"], alt: ["compare"] }, compile: { pos: ["v"], alt: ["record", "collect"] }, complete: { pos: ["adj"], alt: ["full", "all", "complete d"] }, completely: { pos: ["adv"], alt: ["fully"] }, completion: { pos: ["n"], alt: ["end", "complete"] }, complicated: { pos: ["adj"], alt: [] }, comply: { pos: ["v"], alt: [] }, comprehensive: { pos: ["adj"], alt: ["full"] }, comprise: { pos: ["v"], alt: ["have", "contain"] }, compulsory: { pos: ["adj"], alt: ["mandatory"] }, compute: { pos: ["v"], alt: ["calculate"] }, concentrate: { pos: ["v"], alt: ["all"] }, concern: { pos: ["v"], alt: ["applicable"] }, conclusion: { pos: ["n"], alt: ["end", "result"] }, concurrently: { pos: ["adj"], alt: [] }, conduct: { pos: ["v"], alt: ["do"] }, "confine to": { pos: ["v"], alt: ["only"] }, confirm: { pos: ["v"], alt: ["make sure"] }, conflict: { pos: ["n"], alt: ["different", "agree"] }, conform: { pos: ["v"], alt: ["agree"] }, conformance: { pos: ["n"], alt: ["agree"] }, conformity: { pos: ["n"], alt: ["agree"] }, consecutive: { pos: ["adj"], alt: [] }, consecutively: { pos: ["adv"], alt: ["sequence"] }, consequence: { pos: ["n"], alt: ["because of"] }, consider: { pos: ["v"], alt: ["think"] }, considerable: { pos: ["adj"], alt: ["large", "important", "dangerous"] }, "consist of": { pos: ["v"], alt: ["have"] }, consistent: { pos: ["adj"], alt: ["agree"] }, construct: { pos: ["v"], alt: ["assemble"] }, consult: { pos: ["v"], alt: ["refer"] }, contaminant: { pos: ["n"], alt: ["contamination"] }, contaminated: { pos: ["adj"], alt: ["dirty", "contamination"] }, contiguous: { pos: ["adj"], alt: ["adjacent"] }, conventional: { pos: ["adj"], alt: ["standard"] }, converse: { pos: ["adj"], alt: ["opposite"] }, convert: { pos: ["v"], alt: ["change"] }, convey: { pos: ["v"], alt: ["move", "tell"] }, cool: { pos: ["v"], alt: ["decrease", "cool"] }, coordinate: { pos: ["v"], alt: ["synchronized"] }, copy: { pos: ["v"], alt: ["copy", "record"] }, correctness: { pos: ["n"], alt: ["correctly"] }, correspond: { pos: ["v"], alt: ["agree", "same", "different"] }, corresponding: { pos: ["adj"], alt: ["related"] }, corrode: { pos: ["v"], alt: [] }, corrosive: { pos: ["adj"], alt: [] }, couple: { pos: ["v"], alt: ["connect", "attach"] }, cover: { pos: ["v"], alt: ["include", "have"] }, crack: { pos: ["v"], alt: ["open"] }, create: { pos: ["v"], alt: ["make", "cause"] }, critical: { pos: ["adj"], alt: ["careful"] }, cross: { pos: ["v"], alt: ["across", "correctly"] }, curvature: { pos: ["n"], alt: ["bend", "curve"] }, curve: { pos: ["v"], alt: [] }, cycle: { pos: ["v"], alt: [] }, damage: { pos: ["v"], alt: ["damage"] }, damp: { pos: ["adj"], alt: ["moist"] }, dampen: { pos: ["v"], alt: ["decrease"] }, danger: { pos: ["n"], alt: ["risk", "dangerous"] }, dangerously: { pos: ["adv"], alt: ["dangerous"] }, deadly: { pos: ["adj"], alt: ["kill"] }, deaerate: { pos: ["v"], alt: ["bleed"] }, dearm: { pos: ["v"], alt: ["disarm", "remove"] }, decay: { pos: ["v"], alt: ["decrease"] }, decelerate: { pos: ["v"], alt: ["decrease", "slower"] }, decide: { pos: ["v"], alt: ["select", "decision"] }, decontamination: { pos: ["n"], alt: ["clean"] }, decrease: { pos: ["n"], alt: ["decrease"] }, decrement: { pos: ["n"], alt: ["increment"] }, define: { pos: ["v"], alt: ["calculate", "give", "specified"] }, deflect: { pos: ["v"], alt: ["move"] }, deflection: { pos: ["n"], alt: ["movement", "position", "travel"] }, deformed: { pos: ["adj"], alt: ["damaged"] }, defueling: { pos: ["n"], alt: ["defuel"] }, degrease: { pos: ["v"], alt: [] }, "de-ice": { pos: ["v"], alt: [] }, delay: { pos: ["n", "v"], alt: ["interval", "immediately", "after"] }, delete: { pos: ["v"], alt: ["erase", "remove"] }, delicate: { pos: ["adj"], alt: [] }, deliver: { pos: ["v"], alt: ["supply"] }, delivery: { pos: ["n"], alt: ["supply"] }, demand: { pos: ["v"], alt: ["necessary"] }, denote: { pos: ["v"], alt: ["show"] }, dent: { pos: ["v"], alt: [] }, depend: { pos: ["v"], alt: ["if"] }, deplete: { pos: ["v"], alt: ["decrease"] }, deposit: { pos: ["n"], alt: ["particle", "contamination"] }, depress: { pos: ["v"], alt: ["push"] }, depressurize: { pos: ["v"], alt: [] }, describe: { pos: ["v"], alt: ["give"] }, deselect: { pos: ["v"], alt: ["cancel"] }, design: { pos: ["v"], alt: ["have"] }, desired: { pos: ["adj"], alt: ["necessary", "correct"] }, destroy: { pos: ["v"], alt: ["break"] }, detach: { pos: ["v"], alt: ["disconnect", "disengage", "remove"] }, detail: { pos: ["n", "v"], alt: ["instruction", "give", "refer", "specified"] }, detect: { pos: ["v"], alt: ["find", "sense"] }, determine: { pos: ["v"], alt: ["find", "give", "select", "calculate"] }, detrimental: { pos: ["adj"], alt: ["dangerous", "damage"] }, develop: { pos: ["v"], alt: ["start", "cause"] }, deviate: { pos: ["v"], alt: ["obey"] }, devise: { pos: ["v"], alt: ["make", "find"] }, diagnose: { pos: ["v"], alt: ["find"] }, diametrically: { pos: ["adv"], alt: ["opposite"] }, differ: { pos: ["v"], alt: ["different"] }, differentiate: { pos: ["v"], alt: ["identify"] }, difficult: { pos: ["adj"], alt: [] }, difficulty: { pos: ["n"], alt: [] }, dilute: { pos: ["v"], alt: ["mix", "add"] }, dim: { pos: ["v"], alt: ["decrease"] }, diminish: { pos: ["v"], alt: ["decrease"] }, dip: { pos: ["v"], alt: ["momentarily"] }, direct: { pos: ["v"], alt: ["point"] }, disappear: { pos: ["v"], alt: ["view"] }, discharge: { pos: ["v"], alt: ["release", "go"] }, discontinue: { pos: ["v"], alt: [] }, discover: { pos: ["v"], alt: ["find"] }, discrepancy: { pos: ["n"], alt: ["difference"] }, disinfect: { pos: ["v"], alt: [] }, dismantle: { pos: ["v"], alt: ["disassemble"] }, dispatch: { pos: ["v"], alt: ["send"] }, disperse: { pos: ["v"], alt: ["remove"] }, displace: { pos: ["v"], alt: ["move"] }, display: { pos: ["v"], alt: ["show"] }, "dispose of": { pos: ["v"], alt: ["discard"] }, disposition: { pos: ["n"], alt: ["location", "position"] }, disregard: { pos: ["v"], alt: ["ignore"] }, distinct: { pos: ["adj"], alt: ["clear"] }, distinctly: { pos: ["adv"], alt: ["clearly"] }, distort: { pos: ["v"], alt: ["twist"] }, distribute: { pos: ["v"], alt: ["apply", "supply"] }, distribution: { pos: ["n"], alt: [] }, disturb: { pos: ["v"], alt: ["move", "change"] }, don: { pos: ["v"], alt: ["use", "put on"] }, doubt: { pos: ["n"], alt: ["think"] }, downward: { pos: ["adv"], alt: ["down"] }, drag: { pos: ["v"], alt: ["pull"] }, draw: { pos: ["v"], alt: ["make", "pull"] }, dress: { pos: ["v"], alt: ["use", "put on"] }, drift: { pos: ["v"], alt: ["move", "remove"] }, drive: { pos: ["v"], alt: ["move", "remove", "operate"] }, droop: { pos: ["v"], alt: ["move"] }, drop: { pos: ["v"], alt: ["fall", "decrease"] }, "due to": { pos: ["prep"], alt: ["because"] }, dull: { pos: ["adj"], alt: ["dim", "matt"] }, duration: { pos: ["n"], alt: ["during"] }, dust: { pos: ["v"], alt: ["apply"] }, early: { pos: ["adj"], alt: ["short"] }, earth: { pos: ["n", "v"], alt: ["ground"] }, ease: { pos: ["n", "v"], alt: ["easily", "easy"] }, effect: { pos: ["v"], alt: ["do"] }, effective: { pos: ["adj"], alt: ["good"] }, efficacious: { pos: ["adj"], alt: ["good"] }, efficient: { pos: ["adj"], alt: ["satisfactory"] }, efficiently: { pos: ["adv"], alt: ["satisfactorily"] }, efflux: { pos: ["n"], alt: ["exhaust"] }, effort: { pos: ["n"], alt: ["try"] }, either: { pos: ["adj", "conj", "pron"], alt: ["or"] }, ejection: { pos: ["n"], alt: ["eject"] }, elapse: { pos: ["v"], alt: ["time", "after", "interval"] }, eliminate: { pos: ["v"], alt: ["remove", "stop", "prevent"] }, emit: { pos: ["v"], alt: ["from"] }, employ: { pos: ["v"], alt: ["use", "have"] }, empty: { pos: ["v"], alt: ["remove"] }, enable: { pos: ["v"], alt: ["let"] }, encircle: { pos: ["v"], alt: ["around"] }, enclosed: { pos: ["adj"], alt: ["closed"] }, encounter: { pos: ["v"], alt: ["be", "find"] }, end: { pos: ["v"], alt: ["stop", "complete"] }, enforce: { pos: ["v"], alt: ["obey"] }, engagement: { pos: ["n"], alt: ["engage"] }, enlarge: { pos: ["v"], alt: ["increase", "large"] }, enough: { pos: ["adj"], alt: ["sufficient"] }, ensue: { pos: ["v"], alt: ["cause"] }, ensure: { pos: ["v"], alt: ["make sure"] }, enter: { pos: ["v"], alt: ["record", "entry"] }, entire: { pos: ["adj"], alt: ["full", "all"] }, entirely: { pos: ["adv"], alt: ["fully"] }, equal: { pos: ["v"], alt: ["same", "equal"] }, equip: { pos: ["v"], alt: ["install"] }, equipped: { pos: ["adj"], alt: ["have"] }, erect: { pos: ["v"], alt: ["assemble"] }, erratic: { pos: ["adj"], alt: ["irregular"] }, escape: { pos: ["v"], alt: ["deflate", "release"] }, establish: { pos: ["v"], alt: ["make sure"] }, estimate: { pos: ["v"], alt: ["estimate"] }, evaluate: { pos: ["v"], alt: ["examine"] }, evaluation: { pos: ["n"], alt: ["examine"] }, evaporate: { pos: ["v"], alt: ["dry"] }, even: { pos: ["adj"], alt: ["smooth", "same", "flat", "level"] }, evenly: { pos: ["adv"], alt: ["gradually", "equally"] }, event: { pos: ["n"], alt: ["if"] }, eventually: { pos: ["adv"], alt: [] }, every: { pos: ["adj"], alt: ["all", "each", "interval"] }, evidence: { pos: ["n", "v"], alt: ["indication", "sign", "show", "find"] }, evident: { pos: ["adj"], alt: ["find"] }, exact: { pos: ["adj"], alt: ["accurate", "correct"] }, exactly: { pos: ["adv"], alt: ["accurately", "fully", "correct"] }, examination: { pos: ["n"], alt: ["examine", "find"] }, exceed: { pos: ["v"], alt: [] }, except: { pos: ["prep"], alt: [] }, exception: { pos: ["n"], alt: [] }, exceptional: { pos: ["adj"], alt: ["unusual"] }, exceptionally: { pos: ["adv"], alt: ["unusually"] }, excess: { pos: ["adj", "n"], alt: ["unwanted"] }, excessive: { pos: ["adj"], alt: [] }, excessively: { pos: ["adv"], alt: [] }, exchange: { pos: ["v"], alt: ["interchange", "replace"] }, exclude: { pos: ["v"], alt: [] }, excluding: { pos: ["prep"], alt: ["without"] }, execute: { pos: ["v"], alt: ["do"] }, exempt: { pos: ["adj"], alt: ["no"] }, exercise: { pos: ["v"], alt: ["make sure", "careful"] }, exert: { pos: ["v"], alt: ["apply", "put"] }, exhale: { pos: ["v"], alt: ["breathe"] }, exhaust: { pos: ["v"], alt: ["remove", "decrease", "release"] }, exhaustive: { pos: ["adj"], alt: ["all", "full"] }, exist: { pos: ["v"], alt: ["be"] }, expect: { pos: ["v"], alt: ["possible"] }, expel: { pos: ["v"], alt: ["remove", "bleed", "release"] }, explain: { pos: ["v"], alt: ["tell"] }, expose: { pos: ["v"], alt: ["get"] }, extent: { pos: ["n"], alt: ["depth", "length", "width"] }, exterior: { pos: ["n"], alt: ["external"] }, extra: { pos: ["adj"], alt: ["more"] }, extract: { pos: ["v"], alt: ["remove"] }, extreme: { pos: ["adj"], alt: ["very high", "very bad", "very cold", "very hot"] }, extremely: { pos: ["adv"], alt: ["very"] }, exude: { pos: ["v"], alt: [] }, fabricate: { pos: ["v"], alt: ["make"] }, face: { pos: ["v"], alt: ["point", "turn"] }, facilitate: { pos: ["v"], alt: ["help"] }, facility: { pos: ["n"], alt: [] }, factor: { pos: ["n"], alt: ["cause"] }, fail: { pos: ["v"], alt: [] }, failed: { pos: ["adj"], alt: ["defective", "unserviceable"] }, failure: { pos: ["n"], alt: [] }, faint: { pos: ["adj"], alt: ["dim", "intensity", "bright"] }, fall: { pos: ["n"], alt: ["decrease"] }, false: { pos: ["adj"], alt: ["incorrect"] }, falter: { pos: ["v"], alt: ["smoothly", "constant"] }, familiar: { pos: ["adj"], alt: ["know"] }, fashion: { pos: ["n"], alt: ["procedure"] }, fast: { pos: ["adv"], alt: ["quickly"] }, fasten: { pos: ["v"], alt: ["attach", "connect"] }, fatal: { pos: ["adj"], alt: ["kill"] }, faulty: { pos: ["adj"], alt: ["defective", "incorrect", "unserviceable"] }, fear: { pos: ["v"], alt: ["think", "make sure"] }, feasible: { pos: ["adj"], alt: ["possible"] }, feature: { pos: ["v"], alt: ["have"] }, feed: { pos: ["v"], alt: ["put", "supply"] }, few: { pos: ["adj"], alt: ["some"] }, file: { pos: ["v"], alt: ["remove"] }, filing: { pos: ["n"], alt: [] }, film: { pos: ["n"], alt: ["layer"] }, filter: { pos: ["v"], alt: [] }, final: { pos: ["adj"], alt: ["last"] }, finding: { pos: ["n"], alt: ["result"] }, fine: { pos: ["adj"], alt: ["small"] }, "finger-tighten": { pos: ["v"], alt: [] }, finish: { pos: ["v"], alt: ["complete"] }, firmly: { pos: ["adv"], alt: ["tightly"] }, fit: { pos: ["v"], alt: ["install", "attach", "correct"] }, fix: { pos: ["v"], alt: ["attach", "set", "repair", "install"] }, flatness: { pos: ["n"], alt: ["flat"] }, flatten: { pos: ["v"], alt: ["flat"] }, flaw: { pos: ["n"], alt: ["damage", "defective"] }, flex: { pos: ["v"], alt: ["bend"] }, flood: { pos: ["v"], alt: [] }, fluctuate: { pos: ["v"], alt: ["constant"] }, focus: { pos: ["v"], alt: [] }, fold: { pos: ["n"], alt: ["fold"] }, following: { pos: ["adj"], alt: ["these", "follow"] }, forbidden: { pos: ["adj"], alt: [] }, force: { pos: ["v"], alt: ["push"] }, forecast: { pos: ["v"], alt: ["possible"] }, foreign: { pos: ["adj"], alt: ["unwanted"] }, foremost: { pos: ["adj"], alt: [] }, form: { pos: ["n", "v"], alt: ["shape", "be"] }, fortify: { pos: ["v"], alt: ["strong"] }, foul: { pos: ["v"], alt: ["catch", "hit", "touch", "clearance"] }, fouled: { pos: ["adj"], alt: ["dirty", "clogged", "catch"] }, fragile: { pos: ["adj"], alt: [] }, "free from": { pos: ["adj"], alt: ["no"] }, free: { pos: ["v"], alt: ["release"] }, fresh: { pos: ["adj"], alt: ["clean", "new"] }, fuel: { pos: ["v"], alt: ["refuel"] }, fulfill: { pos: ["v"], alt: ["obey"] }, function: { pos: ["v"], alt: ["operate", "move"] }, fundamental: { pos: ["adj"], alt: ["important"] }, further: { pos: ["adj", "adv"], alt: ["more"] }, gain: { pos: ["n", "v"], alt: ["increase", "get"] }, gall: { pos: ["v"], alt: [] }, gap: { pos: ["n"], alt: ["clearance", "distance", "space"] }, garbled: { pos: ["adj"], alt: ["clear", "clearly"] }, garner: { pos: ["v"], alt: ["collect"] }, gaseous: { pos: ["adj"], alt: ["gas"] }, gash: { pos: ["v"], alt: ["damaged"] }, gather: { pos: ["v"], alt: ["collect"] }, gauge: { pos: ["v"], alt: ["measure"] }, generally: { pos: ["adv"], alt: ["usually"] }, generate: { pos: ["v"], alt: ["be", "give", "supply"] }, generous: { pos: ["adj"], alt: ["large"] }, generously: { pos: ["adv"], alt: ["large", "thick"] }, gentle: { pos: ["adj"], alt: ["carefully", "lightly"] }, gently: { pos: ["adv"], alt: ["carefully", "lightly"] }, genuine: { pos: ["adj"], alt: ["correct"] }, get: { pos: ["v"], alt: ["become"] }, "get away": { pos: ["v"], alt: [] }, "get down": { pos: ["v"], alt: ["decrease"] }, "get into": { pos: ["v"], alt: [] }, "get off": { pos: ["v"], alt: [] }, "get to": { pos: ["v"], alt: ["be", "go", "increase"] }, gleam: { pos: ["v"], alt: ["shiny"] }, glitch: { pos: ["n"], alt: ["error"] }, gloss: { pos: ["n"], alt: ["shiny"] }, glow: { pos: ["v"], alt: ["be"] }, glue: { pos: ["v"], alt: ["bond", "attach"] }, gouge: { pos: ["v"], alt: [] }, govern: { pos: ["v"], alt: ["control"] }, grab: { pos: ["v"], alt: ["use", "hold"] }, gradient: { pos: ["n"], alt: ["slope"] }, gradual: { pos: ["adj"], alt: ["gradually"] }, graph: { pos: ["v"], alt: [] }, grasp: { pos: ["v"], alt: ["hold"] }, grave: { pos: ["adj"], alt: ["dangerous"] }, grease: { pos: ["v"], alt: ["lubricate"] }, great: { pos: ["adj"], alt: ["large", "very"] }, greatly: { pos: ["adv"], alt: [] }, grip: { pos: ["n", "v"], alt: ["hold"] }, grow: { pos: ["v"], alt: ["become"] }, guard: { pos: ["v"], alt: [] }, guide: { pos: ["v"], alt: ["put", "move"] }, gush: { pos: ["v"], alt: ["flow"] }, halt: { pos: ["v"], alt: ["stop"] }, halve: { pos: ["v"], alt: [] }, hamper: { pos: ["v"], alt: ["prevent"] }, handle: { pos: ["v"], alt: ["move", "touch", "use", "careful"] }, "hand-tight": { pos: ["adj"], alt: [] }, "hand-tighten": { pos: ["v"], alt: [] }, happen: { pos: ["v"], alt: ["occur"] }, harden: { pos: ["v"], alt: ["hard"] }, harm: { pos: ["v"], alt: ["injury"] }, harmful: { pos: ["adj"], alt: ["dangerous", "injury"] }, harmonize: { pos: ["v"], alt: ["agree", "align"] }, haul: { pos: ["v"], alt: ["tow", "move"] }, "have to": { pos: ["v"], alt: [] }, hazard: { pos: ["n"], alt: ["dangerous"] }, hazardous: { pos: ["adj"], alt: ["dangerous"] }, hazy: { pos: ["adj"], alt: [] }, head: { pos: ["v"], alt: ["point"] }, heat: { pos: ["v"], alt: ["heat", "hot"] }, heighten: { pos: ["v"], alt: ["increase"] }, help: { pos: ["n"], alt: ["aid"] }, helpful: { pos: ["adj"], alt: ["help"] }, hesitation: { pos: ["n"], alt: ["smoothly", "correctly", "immediately"] }, highly: { pos: ["adv"], alt: ["very"] }, hinder: { pos: ["v"], alt: ["prevent", "decrease", "blockage", "clogged"] }, hinge: { pos: ["v"], alt: ["turn"] }, hitch: { pos: ["v"], alt: ["connect"] }, hoist: { pos: ["v"], alt: ["lift"] }, hold: { pos: ["n"], alt: ["hold"] }, "hold back": { pos: ["v"], alt: ["prevent"] }, "hold off": { pos: ["v"], alt: ["prevent"] }, hook: { pos: ["v"], alt: ["put"] }, "hook up": { pos: ["v"], alt: ["connect"] }, house: { pos: ["v"], alt: ["contain"] }, however: { pos: ["adv"], alt: ["but"] }, huge: { pos: ["adj"], alt: ["large"] }, hum: { pos: ["v"], alt: [] }, hurt: { pos: ["v"], alt: ["injury"] }, identical: { pos: ["adj"], alt: ["same"] }, idle: { pos: ["v"], alt: [] }, ignite: { pos: ["v"], alt: [] }, immediate: { pos: ["adj"], alt: ["immediately"] }, immerse: { pos: ["v"], alt: ["soak"] }, immobilize: { pos: ["v"], alt: ["lock"] }, impact: { pos: ["n", "v"], alt: ["hit", "effect"] }, impair: { pos: ["v"], alt: ["decrease"] }, implement: { pos: ["v"], alt: ["do"] }, implementation: { pos: ["n"], alt: ["do"] }, impossible: { pos: ["adj"], alt: ["cannot"] }, impregnate: { pos: ["v"], alt: ["soak"] }, impression: { pos: ["n"], alt: ["think"] }, improper: { pos: ["adj"], alt: ["incorrect"] }, improperly: { pos: ["adv"], alt: ["incorrectly"] }, improve: { pos: ["v"], alt: ["better"] }, impurity: { pos: ["n"], alt: ["contamination"] }, inactive: { pos: ["adj"], alt: [] }, inadvertent: { pos: ["adj"], alt: ["accidental"] }, inadvertently: { pos: ["adv"], alt: ["accidentally"] }, incline: { pos: ["n"], alt: ["slope"] }, including: { pos: ["prep"], alt: ["thru", "with"] }, incompatible: { pos: ["adj"], alt: [] }, incomplete: { pos: ["adj"], alt: ["all"] }, incorporate: { pos: ["v"], alt: ["include", "have"] }, incorporation: { pos: ["n"], alt: ["include"] }, increase: { pos: ["n"], alt: ["increase"] }, incur: { pos: ["v"], alt: ["cause"] }, independent: { pos: ["adj"], alt: ["independently"] }, indicate: { pos: ["v"], alt: ["show", "identify", "specified"] }, induce: { pos: ["v"], alt: ["cause"] }, ineffective: { pos: ["adj"], alt: ["unserviceable"] }, inflammable: { pos: ["adj"], alt: ["flammable"] }, inform: { pos: ["v"], alt: ["tell"] }, ingest: { pos: ["v"], alt: ["swallow"] }, ingress: { pos: ["n"], alt: [] }, inhale: { pos: ["v"], alt: ["breathe"] }, inhibit: { pos: ["v"], alt: ["prevent"] }, initiate: { pos: ["v"], alt: ["start"] }, inject: { pos: ["v"], alt: ["put"] }, injection: { pos: ["n"], alt: ["put"] }, injure: { pos: ["v"], alt: ["injury"] }, inoperative: { pos: ["adj"], alt: ["off"] }, insert: { pos: ["v"], alt: ["put", "engage"] }, inside: { pos: ["adj", "n", "prep"], alt: ["inner", "in", "into"] }, inspect: { pos: ["v"], alt: ["examine", "inspection"] }, instead: { pos: ["adv"], alt: ["alternative"] }, "instead of": { pos: ["prep"], alt: ["alternative"] }, insufficient: { pos: ["adj"], alt: [] }, insure: { pos: ["v"], alt: ["make sure"] }, intact: { pos: ["adj"], alt: [] }, integral: { pos: ["adj"], alt: ["part"] }, interconnect: { pos: ["v"], alt: ["connect"] }, interfere: { pos: ["v"], alt: ["hit", "catch", "touch"] }, interference: { pos: ["n"], alt: ["hit", "catch", "touch"] }, interior: { pos: ["n"], alt: ["internally", "internal"] }, intermediate: { pos: ["adj"], alt: ["middle", "between"] }, interrupt: { pos: ["v"], alt: ["stop"] }, intersect: { pos: ["v"], alt: [] }, investigate: { pos: ["v"], alt: ["investigation"] }, inward: { pos: ["adj", "adv"], alt: ["inner", "in"] }, irregularity: { pos: ["n"], alt: ["damage", "irregular", "unusual"] }, isolation: { pos: ["n"], alt: ["isolate"] }, jack: { pos: ["v"], alt: [] }, jam: { pos: ["v"], alt: ["freely"] }, job: { pos: ["n"], alt: ["work", "task"] }, join: { pos: ["v"], alt: ["bond", "attach", "connect"] }, just: { pos: ["adv"], alt: ["immediately"] }, key: { pos: ["v"], alt: ["refer"] }, kind: { pos: ["n"], alt: ["type"] }, kink: { pos: ["v"], alt: [] }, knock: { pos: ["v"], alt: ["hit"] }, label: { pos: ["v"], alt: ["identify"] }, lack: { pos: ["n"], alt: [] }, land: { pos: ["v"], alt: [] }, last: { pos: ["v"], alt: ["continue"] }, later: { pos: ["adj", "adv"], alt: ["subsequent", "then", "subsequently", "when", "after"] }, lay: { pos: ["v"], alt: ["put"] }, lead: { pos: ["v"], alt: ["put"] }, leak: { pos: ["v"], alt: ["leak"] }, least: { pos: ["adv"], alt: ["minimum"] }, leave: { pos: ["v"], alt: ["keep", "stay", "go"] }, "left-hand": { pos: ["adj"], alt: ["left"] }, legible: { pos: ["adj"], alt: ["read"] }, lengthen: { pos: ["v"], alt: ["increase"] }, lethal: { pos: ["adj"], alt: ["kill"] }, level: { pos: ["v"], alt: ["level"] }, liberal: { pos: ["adj"], alt: ["large", "thick"] }, liberally: { pos: ["adv"], alt: ["large", "thick"] }, lie: { pos: ["v"], alt: ["be"] }, light: { pos: ["v"], alt: [] }, limitation: { pos: ["n"], alt: ["limit"] }, limited: { pos: ["adj"], alt: ["small"] }, link: { pos: ["v"], alt: ["connect", "attach"] }, list: { pos: ["v"], alt: ["record", "show"] }, little: { pos: ["adj"], alt: ["small", "short"] }, load: { pos: ["v"], alt: ["install"] }, locate: { pos: ["v"], alt: ["find", "engage", "put"] }, log: { pos: ["v"], alt: ["record"] }, loop: { pos: ["v"], alt: ["loop"] }, lose: { pos: ["v"], alt: ["decrease"] }, lost: { pos: ["adj"], alt: ["decrease"] }, lowermost: { pos: ["adj"], alt: ["bottom"] }, lukewarm: { pos: ["adj"], alt: ["warm"] }, major: { pos: ["adj"], alt: ["primary"] }, makecertain: { pos: ["v"], alt: ["make sure"] }, maladjusted: { pos: ["adj"], alt: [] }, manipulate: { pos: ["v"], alt: ["move", "adjust"] }, mark: { pos: ["v"], alt: ["identify", "mark"] }, mask: { pos: ["v"], alt: ["apply"] }, match: { pos: ["v"], alt: ["align", "agree"] }, mate: { pos: ["v"], alt: ["engage", "together"] }, matter: { pos: ["n"], alt: ["material"] }, may: { pos: ["v"], alt: ["can", "possibly"] }, medium: { pos: ["adj"], alt: ["moderate"] }, meet: { pos: ["v"], alt: ["engage", "touch"] }, mention: { pos: ["v"], alt: ["give"] }, mesh: { pos: ["v"], alt: ["engage"] }, meteorological: { pos: ["adj"], alt: ["weather"] }, mid: { pos: ["adj"], alt: ["middle"] }, mild: { pos: ["adj"], alt: ["weak"] }, minimize: { pos: ["v"], alt: ["minimum"] }, minor: { pos: ["adj"], alt: ["small"] }, miscellaneous: { pos: ["adj"], alt: ["other", "all"] }, misrigged: { pos: ["adj"], alt: [] }, mix: { pos: ["n"], alt: ["mixture"] }, modify: { pos: ["v"], alt: ["change"] }, moisten: { pos: ["v"], alt: ["moist"] }, momentary: { pos: ["adj"], alt: ["momentarily"] }, motion: { pos: ["n"], alt: ["movement"] }, motor: { pos: ["v"], alt: [] }, mount: { pos: ["v"], alt: ["install", "attach", "put"] }, nearly: { pos: ["adv"], alt: ["almost"] }, need: { pos: ["v"], alt: ["necessary"] }, neither: { pos: ["adj", "pron"], alt: [] }, neutralize: { pos: ["v"], alt: ["neutral"] }, never: { pos: ["adv"], alt: [] }, next: { pos: ["adv"], alt: ["then"] }, "next to": { pos: ["prep"], alt: ["adjacent to"] }, noisy: { pos: ["adj"], alt: ["noise"] }, nor: { pos: ["conj"], alt: ["not"] }, normal: { pos: ["adj"], alt: ["usual", "correct"] }, normally: { pos: ["adv"], alt: ["usually", "correctly"] }, note: { pos: ["v"], alt: ["record"] }, notify: { pos: ["v"], alt: ["tell", "contact", "write"] }, now: { pos: ["adv"], alt: [] }, observe: { pos: ["v"], alt: ["monitor", "see", "obey"] }, obstruct: { pos: ["v"], alt: ["catch", "prevent", "blockage"] }, obstructed: { pos: ["adj"], alt: ["blocked", "clogged"] }, obstruction: { pos: ["n"], alt: [] }, obtain: { pos: ["v"], alt: ["get"] }, often: { pos: ["adv"], alt: ["frequently"] }, oil: { pos: ["v"], alt: ["lubricate"] }, "oil-free": { pos: ["adj"], alt: [] }, old: { pos: ["adj"], alt: ["remaining", "used", "expired"] }, omit: { pos: ["v"], alt: ["ignore"] }, once: { pos: ["adv", "conj"], alt: ["when"] }, opaque: { pos: ["adj"], alt: [] }, operable: { pos: ["adj"], alt: ["operate"] }, operational: { pos: ["adj"], alt: ["serviceable", "operate"] }, opportunity: { pos: ["n"], alt: [] }, option: { pos: ["n"], alt: ["alternative", "possible", "can"] }, order: { pos: ["n", "v"], alt: ["sequence", "tell"] }, orient: { pos: ["v"], alt: ["point"] }, origin: { pos: ["n"], alt: ["source"] }, original: { pos: ["adj"], alt: ["initial"] }, originate: { pos: ["v"], alt: ["source"] }, otherwise: { pos: ["adv"], alt: ["differently"] }, outline: { pos: ["v"], alt: ["give"] }, outside: { pos: ["adj", "adv", "n", "prep"], alt: ["external", "outer", "outdoors", "near"] }, outwards: { pos: ["adv"], alt: ["out"] }, over: { pos: ["prep"], alt: ["above", "along", "on"] }, overfill: { pos: ["v"], alt: [] }, overfull: { pos: ["adj"], alt: [] }, overhaul: { pos: ["v"], alt: [] }, overheat: { pos: ["v"], alt: [] }, overlap: { pos: ["v"], alt: ["overlap"] }, overtighten: { pos: ["v"], alt: [] }, pack: { pos: ["v"], alt: ["put", "fill"] }, part: { pos: ["v"], alt: ["disconnect"] }, partial: { pos: ["adj"], alt: [] }, partially: { pos: ["adv"], alt: [] }, particular: { pos: ["adj"], alt: ["very"] }, particularly: { pos: ["adv"], alt: ["very"] }, partly: { pos: ["adv"], alt: [] }, pass: { pos: ["v"], alt: ["go", "through", "give"] }, passage: { pos: ["n"], alt: ["flow", "hole", "opening"] }, past: { pos: ["prep"], alt: ["around", "through"] }, penetrate: { pos: ["v"], alt: [] }, people: { pos: ["n"], alt: ["person", "personnel"] }, per: { pos: ["prep"], alt: ["refer"] }, perforated: { pos: ["adj"], alt: ["hole"] }, perform: { pos: ["v"], alt: ["do", "measure"] }, periodically: { pos: ["adv"], alt: ["interval"] }, permissible: { pos: ["adj"], alt: ["permitted"] }, permit: { pos: ["v"], alt: ["let"] }, persist: { pos: ["v"], alt: ["continue"] }, persistent: { pos: ["adj"], alt: ["continuous"] }, pertinent: { pos: ["adj"], alt: ["applicable"] }, picket: { pos: ["v"], alt: ["moor"] }, pierced: { pos: ["adj"], alt: ["hole"] }, placard: { pos: ["v"], alt: ["put"] }, place: { pos: ["n", "v"], alt: ["position", "area", "put"] }, plot: { pos: ["v"], alt: ["make"] }, plug: { pos: ["v"], alt: ["connect", "seal"] }, poor: { pos: ["adj"], alt: ["defective", "unserviceable"] }, pop: { pos: ["v"], alt: ["open", "protrude", "out"] }, port: { pos: ["adj"], alt: ["left"] }, portion: { pos: ["n"], alt: ["piece", "part"] }, position: { pos: ["v"], alt: ["put", "set"] }, potential: { pos: ["adj"], alt: ["possible"] }, pour: { pos: ["v"], alt: ["put"] }, power: { pos: ["v"], alt: ["supply"] }, precautionary: { pos: ["adj"], alt: ["precaution"] }, precede: { pos: ["v"], alt: ["before"] }, precise: { pos: ["adj"], alt: ["accurate"] }, precisely: { pos: ["adv"], alt: ["accurately"] }, preferable: { pos: ["adj"], alt: ["recommend"] }, preferably: { pos: ["adv"], alt: [] }, preheat: { pos: ["v"], alt: ["heat"] }, preload: { pos: ["v"], alt: [] }, premature: { pos: ["adj"], alt: ["before"] }, prematurely: { pos: ["adv"], alt: ["before"] }, preparation: { pos: ["n"], alt: ["prepare"] }, prescribed: { pos: ["adj"], alt: ["specified"] }, presence: { pos: ["n"], alt: ["be"] }, present: { pos: ["adj", "v"], alt: ["be", "give", "show"] }, preserve: { pos: ["v"], alt: [] }, preset: { pos: ["v"], alt: ["set"] }, press: { pos: ["v"], alt: ["push"] }, preventive: { pos: ["adj"], alt: ["prevent"] }, primarily: { pos: ["adv"], alt: ["primary"] }, prime: { pos: ["v"], alt: ["fill", "put"] }, principal: { pos: ["adj"], alt: ["primary"] }, "prior to": { pos: ["prep"], alt: ["before"] }, priority: { pos: ["n"], alt: ["important", "before", "first"] }, probability: { pos: ["n"], alt: ["risk"] }, probable: { pos: ["adj"], alt: ["risk"] }, probe: { pos: ["v"], alt: ["find"] }, proceed: { pos: ["v"], alt: ["continue", "during", "while"] }, process: { pos: ["n", "v"], alt: ["procedure", "do", "p rocedure"] }, produce: { pos: ["v"], alt: ["cause", "give", "make", "supply"] }, product: { pos: ["n"], alt: [] }, profile: { pos: ["n"], alt: ["contour"] }, program: { pos: ["n"], alt: ["sequence"] }, progress: { pos: ["n", "v"], alt: ["continue"] }, progressive: { pos: ["adj"], alt: ["gradually"] }, progressively: { pos: ["adv"], alt: ["gradually"] }, prohibit: { pos: ["v"], alt: ["prevent"] }, prolonged: { pos: ["adj"], alt: ["long"] }, prompt: { pos: ["adj"], alt: ["immediately"] }, propagation: { pos: ["n"], alt: ["increase"] }, proper: { pos: ["adj"], alt: ["correct"] }, properly: { pos: ["adv"], alt: ["correctly"] }, proportional: { pos: ["adj"], alt: ["relation", "proportion"] }, proportionally: { pos: ["adv"], alt: ["relation"] }, protect: { pos: ["v"], alt: ["prevent", "protection"] }, provide: { pos: ["v"], alt: ["give", "supply", "if"] }, proximity: { pos: ["n"], alt: ["near"] }, pump: { pos: ["v"], alt: ["remove", "move"] }, puncture: { pos: ["v"], alt: ["hole"] }, purge: { pos: ["v"], alt: ["remove"] }, purify: { pos: ["v"], alt: ["clean"] }, qualified: { pos: ["adj"], alt: ["approved"] }, quarterly: { pos: ["adv"], alt: ["interval"] }, questionable: { pos: ["adj"], alt: [] }, quick: { pos: ["adj"], alt: ["quickly"] }, quit: { pos: ["v"], alt: ["go", "stop"] }, quote: { pos: ["v"], alt: ["give"] }, raise: { pos: ["v"], alt: ["lift", "increase", "retract"] }, rapid: { pos: ["adj"], alt: ["fast"] }, rapidly: { pos: ["adv"], alt: ["quickly"] }, "re-": { pos: ["prefix"], alt: [] }, reach: { pos: ["v"], alt: ["get", "touch", "be"] }, reactivate: { pos: ["v"], alt: ["activate"] }, reading: { pos: ["n"], alt: ["indication"] }, readjust: { pos: ["v"], alt: ["adjust"] }, ready: { pos: ["adj", "v"], alt: ["prepare"] }, real: { pos: ["adj"], alt: ["agree"] }, "rear of": { pos: ["prep"], alt: ["behind"] }, rearmost: { pos: ["adj"], alt: ["rear"] }, reason: { pos: ["n"], alt: ["cause", "because of"] }, reassemble: { pos: ["v"], alt: ["assemble"] }, rebuild: { pos: ["v"], alt: ["assemble"] }, recess: { pos: ["v"], alt: ["recess"] }, recharge: { pos: ["v"], alt: ["charge", "fill", "pressurize"] }, recheck: { pos: ["v"], alt: ["measure", "examine", "check"] }, reclaim: { pos: ["v"], alt: ["repair"] }, recleat: { pos: ["v"], alt: ["attach"] }, reclose: { pos: ["v"], alt: ["close"] }, recoil: { pos: ["v"], alt: ["wind"] }, recondition: { pos: ["v"], alt: ["repair"] }, reconstruction: { pos: ["n"], alt: ["repair"] }, recover: { pos: ["v"], alt: ["collect"] }, rectify: { pos: ["v"], alt: ["correct"] }, recur: { pos: ["v"], alt: ["occur"] }, reduce: { pos: ["v"], alt: ["decrease"] }, reference: { pos: ["n"], alt: ["refer"] }, referenced: { pos: ["adj"], alt: [] }, refill: { pos: ["v"], alt: ["fill"] }, refit: { pos: ["v"], alt: ["install", "repair"] }, reflect: { pos: ["v"], alt: ["reflection"] }, register: { pos: ["v"], alt: ["show"] }, regrease: { pos: ["v"], alt: ["apply", "more"] }, regulate: { pos: ["v"], alt: ["control", "adjust"] }, regulation: { pos: ["n"], alt: ["adjustment", "control"] }, reinflate: { pos: ["v"], alt: ["inflate"] }, reinforce: { pos: ["v"], alt: [] }, reinstall: { pos: ["v"], alt: ["install"] }, reinstallation: { pos: ["n"], alt: ["installation"] }, rejection: { pos: ["n"], alt: ["reject"] }, relate: { pos: ["v"], alt: ["related"] }, relay: { pos: ["v"], alt: ["send"] }, relevant: { pos: ["adj"], alt: ["related", "their", "its"] }, relieve: { pos: ["v"], alt: ["release"] }, remain: { pos: ["v"], alt: ["stay"] }, remnant: { pos: ["n"], alt: ["remaining"] }, removable: { pos: ["adj"], alt: ["remove"] }, render: { pos: ["v"], alt: ["make"] }, renew: { pos: ["v"], alt: ["new"] }, renovate: { pos: ["v"], alt: ["repair", "new"] }, repack: { pos: ["v"], alt: ["put", "fill"] }, repaint: { pos: ["v"], alt: ["paint"] }, repairable: { pos: ["adj"], alt: ["repair"] }, repeat: { pos: ["v"], alt: ["again"] }, repeated: { pos: ["adj"], alt: [] }, repeatedly: { pos: ["adv"], alt: [] }, replenish: { pos: ["v"], alt: ["fill", "add", "refuel"] }, reposition: { pos: ["v"], alt: ["move", "put", "set"] }, represent: { pos: ["v"], alt: ["show"] }, repressurize: { pos: ["v"], alt: ["pressurize"] }, request: { pos: ["n", "v"], alt: ["tell", "write"] }, require: { pos: ["v"], alt: ["necessary"] }, reseal: { pos: ["v"], alt: ["seal"] }, reset: { pos: ["v"], alt: ["set"] }, residual: { pos: ["adj"], alt: ["remaining"] }, residue: { pos: ["n"], alt: ["remaining"] }, respective: { pos: ["adj"], alt: ["related", "correct"] }, respectively: { pos: ["adv"], alt: ["related"] }, respond: { pos: ["v"], alt: ["result"] }, rest: { pos: ["n", "v"], alt: ["remaining", "be", "put"] }, restart: { pos: ["v"], alt: ["start"] }, restore: { pos: ["v"], alt: ["repair", "put"] }, restrain: { pos: ["v"], alt: ["hold", "stop", "prevent", "limit"] }, restrict: { pos: ["v"], alt: ["decrease", "prevent", "only", "limit"] }, result: { pos: ["v"], alt: ["cause", "result"] }, resume: { pos: ["v"], alt: ["start", "continue"] }, retain: { pos: ["v"], alt: ["keep"] }, retorque: { pos: ["v"], alt: ["torque"] }, retouch: { pos: ["v"], alt: ["apply", "paint"] }, retractable: { pos: ["adj"], alt: ["retract"] }, return: { pos: ["n", "v"], alt: ["go"] }, reusable: { pos: ["adj"], alt: ["use"] }, reuse: { pos: ["v"], alt: ["use"] }, reveal: { pos: ["v"], alt: ["show"] }, reverse: { pos: ["adj", "v"], alt: ["opposite"] }, review: { pos: ["n"], alt: ["inspection", "examine"] }, rewind: { pos: ["v"], alt: ["wind"] }, rework: { pos: ["v"], alt: [] }, rig: { pos: ["v"], alt: ["adjust"] }, "right-hand": { pos: ["adj"], alt: ["right"] }, rinse: { pos: ["v"], alt: ["flush", "remove", "clean"] }, ripped: { pos: ["adj"], alt: ["damaged"] }, rise: { pos: ["n", "v"], alt: ["increase"] }, "rope off": { pos: ["v"], alt: [] }, rotary: { pos: ["adj"], alt: ["turn"] }, rotate: { pos: ["v"], alt: ["turn"] }, rotation: { pos: ["n"], alt: ["turn"] }, rotational: { pos: ["adj"], alt: ["turn"] }, roughen: { pos: ["v"], alt: ["rough"] }, roughness: { pos: ["n"], alt: ["rough"] }, round: { pos: ["adj"], alt: ["circular"] }, route: { pos: ["n", "v"], alt: ["routing", "put"] }, routine: { pos: ["adj"], alt: ["usual"] }, run: { pos: ["v"], alt: ["operate"] }, running: { pos: ["adj"], alt: ["flush"] }, "safety-clip": { pos: ["v"], alt: ["lock", "safety"] }, "safety-wire": { pos: ["v"], alt: ["lock", "safety"] }, sample: { pos: ["v"], alt: ["sample"] }, saturate: { pos: ["v"], alt: ["soak"] }, save: { pos: ["v"], alt: ["keep"] }, scan: { pos: ["v"], alt: ["examine"] }, scored: { pos: ["adj"], alt: [] }, scrap: { pos: ["v"], alt: ["discard"] }, scrape: { pos: ["v"], alt: ["remove"] }, scratched: { pos: ["adj"], alt: [] }, screw: { pos: ["v"], alt: ["turn", "attach"] }, scrub: { pos: ["v"], alt: ["clean"] }, search: { pos: ["v"], alt: ["examine"] }, seat: { pos: ["v"], alt: ["install", "against"] }, secure: { pos: ["adj", "v"], alt: ["tight", "safe", "correctly", "attach", "safety"] }, securely: { pos: ["adv"], alt: ["correctly", "safely", "tight"] }, security: { pos: ["n"], alt: ["correctly"] }, seek: { pos: ["v"], alt: ["get"] }, seepage: { pos: ["n"], alt: ["leakage"] }, seized: { pos: ["adj"], alt: ["catch", "move", "turn"] }, separable: { pos: ["adj"], alt: ["disassemble", "disconnect"] }, separate: { pos: ["adj", "v"], alt: ["isolated", "disconnect", "divide"] }, separately: { pos: ["adv"], alt: ["independently"] }, serious: { pos: ["adj"], alt: ["important", "dangerous"] }, serrated: { pos: ["adj"], alt: ["serration"] }, serve: { pos: ["v"], alt: [] }, service: { pos: ["v"], alt: ["servicing"] }, serviceability: { pos: ["n"], alt: ["serviceable"] }, setting: { pos: ["n"], alt: ["adjustment", "position", "set"] }, settle: { pos: ["v"], alt: ["collect", "stable"] }, sever: { pos: ["v"], alt: ["cut"] }, several: { pos: ["adj"], alt: ["some"] }, severe: { pos: ["adj"], alt: ["dangerous"] }, shall: { pos: ["v"], alt: ["must"] }, shape: { pos: ["v"], alt: ["shape"] }, sharply: { pos: ["adv"], alt: ["quickly", "suddenly"] }, shear: { pos: ["v"], alt: ["break", "cut"] }, shield: { pos: ["v"], alt: ["prevent", "protection"] }, shift: { pos: ["v"], alt: ["move"] }, shorten: { pos: ["v"], alt: ["decrease"] }, should: { pos: ["v"], alt: ["must", "if"] }, "shut down": { pos: ["v"], alt: ["stop"] }, sideways: { pos: ["adv"], alt: ["side"] }, sight: { pos: ["n", "v"], alt: ["view", "look"] }, significant: { pos: ["adj"], alt: ["important"] }, silence: { pos: ["v"], alt: ["stop"] }, similar: { pos: ["adj"], alt: ["equivalent"] }, simultaneous: { pos: ["adj"], alt: [] }, simultaneously: { pos: ["adv"], alt: [] }, situated: { pos: ["adj"], alt: ["install", "be"] }, situation: { pos: ["n"], alt: ["condition"] }, size: { pos: ["n"], alt: ["dimension"] }, skid: { pos: ["v"], alt: [] }, slack: { pos: ["adj", "n"], alt: [] }, slacken: { pos: ["v"], alt: [] }, slackness: { pos: ["n"], alt: [] }, slave: { pos: ["v"], alt: ["control"] }, slide: { pos: ["v"], alt: ["move"] }, slight: { pos: ["adj"], alt: ["small", "light"] }, slightly: { pos: ["adv"], alt: ["small"] }, slip: { pos: ["v"], alt: ["move", "remove"] }, "slow down": { pos: ["v"], alt: ["decrease"] }, sluggish: { pos: ["adj"], alt: ["slow"] }, smear: { pos: ["v"], alt: ["apply"] }, smooth: { pos: ["v"], alt: ["smooth"] }, snag: { pos: ["v"], alt: ["catch"] }, snap: { pos: ["n", "v"], alt: ["click", "break", "until", "prevent"] }, soapy: { pos: ["adj"], alt: [] }, soften: { pos: ["v"], alt: [] }, soiled: { pos: ["adj"], alt: ["dirty"] }, solidify: { pos: ["v"], alt: ["solid"] }, solve: { pos: ["v"], alt: ["solution"] }, soon: { pos: ["adv"], alt: ["time"] }, sound: { pos: ["v"], alt: ["operate"] }, space: { pos: ["v"], alt: ["distance"] }, spacing: { pos: ["n"], alt: ["distance"] }, spanwise: { pos: ["adj"], alt: [] }, sparingly: { pos: ["adv"], alt: ["quantity"] }, spark: { pos: ["v"], alt: ["spark"] }, specific: { pos: ["adj"], alt: ["approved", "specified"] }, specifically: { pos: ["adv"], alt: ["specially"] }, speck: { pos: ["n"], alt: ["particle"] }, speech: { pos: ["n"], alt: ["voice"] }, spillage: { pos: ["n"], alt: ["contamination", "spill"] }, spin: { pos: ["v"], alt: [] }, splash: { pos: ["v"], alt: ["get"] }, splined: { pos: ["adj"], alt: [] }, split: { pos: ["adj", "v"], alt: ["damaged", "divide", "break"] }, spot: { pos: ["n", "v"], alt: ["mark", "find"] }, spread: { pos: ["v"], alt: ["apply"] }, spring: { pos: ["v"], alt: ["move"] }, spurious: { pos: ["adj"], alt: ["unwanted"] }, stability: { pos: ["n"], alt: ["stable"] }, stabilization: { pos: ["n"], alt: ["stable"] }, stabilize: { pos: ["v"], alt: ["stable"] }, stage: { pos: ["n"], alt: ["step"] }, stained: { pos: ["adj"], alt: [] }, stamp: { pos: ["v"], alt: ["put", "identify"] }, stand: { pos: ["v"], alt: ["stay"] }, starboard: { pos: ["adj"], alt: ["right"] }, state: { pos: ["n", "v"], alt: ["condition", "tell"] }, station: { pos: ["v"], alt: ["put"] }, stationary: { pos: ["adj"], alt: ["stable", "stop"] }, steadily: { pos: ["adv"], alt: ["continuously"] }, steady: { pos: ["adj"], alt: ["stable"] }, stick: { pos: ["v"], alt: ["attach", "freely", "catch"] }, sticky: { pos: ["adj"], alt: ["tacky"] }, stiff: { pos: ["adj"], alt: ["move"] }, still: { pos: ["adv"], alt: ["stay", "continue"] }, stimulate: { pos: ["v"], alt: ["increase"] }, stir: { pos: ["v"], alt: ["mix"] }, store: { pos: ["v"], alt: ["keep", "contain"] }, straighten: { pos: ["v"], alt: ["straight"] }, strain: { pos: ["v"], alt: [] }, strap: { pos: ["v"], alt: ["attach"] }, stress: { pos: ["v"], alt: [] }, strictly: { pos: ["adv"], alt: ["fully"] }, strike: { pos: ["v"], alt: ["hit"] }, strip: { pos: ["v"], alt: ["remove"] }, striped: { pos: ["adj"], alt: ["stripe"] }, stroke: { pos: ["n"], alt: ["travel"] }, submerge: { pos: ["v"], alt: ["put"] }, submit: { pos: ["v"], alt: ["send"] }, "subsequent to": { pos: ["prep"], alt: ["after"] }, substance: { pos: ["n"], alt: ["material"] }, substitute: { pos: ["adj", "n", "v"], alt: ["equivalent", "alternative", "replace"] }, successful: { pos: ["adj"], alt: ["correct", "satisfactory"] }, suck: { pos: ["v"], alt: ["remove"] }, suitable: { pos: ["adj"], alt: ["applicable", "correct"] }, suitably: { pos: ["adv"], alt: ["sufficiently"] }, support: { pos: ["n", "v"], alt: ["hold"] }, surplus: { pos: ["adj"], alt: ["unwanted"] }, surrounding: { pos: ["adj"], alt: ["adjacent", "around"] }, survey: { pos: ["v"], alt: ["examine", "inspection"] }, suspect: { pos: ["adj", "v"], alt: ["think"] }, suspend: { pos: ["v"], alt: ["hang", "stop"] }, swap: { pos: ["v"], alt: ["interchange"] }, sweep: { pos: ["v"], alt: [] }, swing: { pos: ["v"], alt: ["move", "calibrate"] }, switch: { pos: ["v"], alt: ["set"] }, "switch off": { pos: ["v"], alt: ["set", "stop", "de - energize"] }, "switch on": { pos: ["v"], alt: ["set", "start", "energize"] }, synchronize: { pos: ["v"], alt: ["adjust"] }, take: { pos: ["v"], alt: ["remove", "read", "get", "necessary"] }, "take care": { pos: ["v"], alt: ["make sure", "obey", "do not", "careful"] }, talk: { pos: ["v"], alt: ["speak"] }, tape: { pos: ["v"], alt: [] }, taut: { pos: ["adj"], alt: [] }, tear: { pos: ["v"], alt: ["damage"] }, technique: { pos: ["n"], alt: ["method"] }, tension: { pos: ["v"], alt: [] }, terminate: { pos: ["v"], alt: ["stop"] }, test: { pos: ["v"], alt: ["test"] }, therefore: { pos: ["adv"], alt: ["thus"] }, thin: { pos: ["v"], alt: ["liquid"] }, thorough: { pos: ["adj"], alt: ["full"] }, thoroughly: { pos: ["adv"], alt: ["fully"] }, thread: { pos: ["v"], alt: ["put", "turn"] }, threaded: { pos: ["adj"], alt: [] }, throughout: { pos: ["prep"], alt: ["during"] }, tie: { pos: ["v"], alt: ["attach"] }, till: { pos: ["conj"], alt: ["until"] }, time: { pos: ["v"], alt: ["time"] }, tip: { pos: ["n", "v"], alt: ["point", "tilt"] }, topoff: { pos: ["v"], alt: ["fill"] }, toward: { pos: ["prep"], alt: ["to", "direction"] }, toxic: { pos: ["adj"], alt: ["poisonous"] }, trace: { pos: ["n", "v"], alt: ["sign", "find"] }, track: { pos: ["v"], alt: ["monitor"] }, trained: { pos: ["adj"], alt: ["approved"] }, transfer: { pos: ["n", "v"], alt: ["movement", "supply", "move", "install"] }, transition: { pos: ["n"], alt: ["change"] }, transport: { pos: ["v"], alt: ["send"] }, trapped: { pos: ["adj"], alt: ["caught"] }, travel: { pos: ["v"], alt: ["go", "move"] }, treat: { pos: ["v"], alt: ["apply", "touch"] }, trigger: { pos: ["v"], alt: ["cause", "start"] }, trim: { pos: ["v"], alt: ["cut"] }, trip: { pos: ["v"], alt: ["open", "release"] }, troubleshoot: { pos: ["v"], alt: [] }, true: { pos: ["adj"], alt: ["correct", "agree"] }, tuck: { pos: ["v"], alt: ["put"] }, "turn off": { pos: ["v"], alt: ["set", "stop", "de - energize"] }, "turn on": { pos: ["v"], alt: ["set", "start", "energize"] }, "turn over": { pos: ["v"], alt: ["turn"] }, twice: { pos: ["adv"], alt: [] }, unable: { pos: ["adj"], alt: ["cannot"] }, unauthorized: { pos: ["adj"], alt: [] }, uncap: { pos: ["v"], alt: ["remove"] }, unclip: { pos: ["v"], alt: ["remove"] }, uncoil: { pos: ["v"], alt: ["unwind"] }, uncontaminated: { pos: ["adj"], alt: ["clean", "contamination"] }, uncouple: { pos: ["v"], alt: ["disconnect"] }, undamaged: { pos: ["adj"], alt: [] }, under: { pos: ["prep"], alt: ["below", "in"] }, underneath: { pos: ["prep"], alt: ["below"] }, underside: { pos: ["n"], alt: [] }, undertake: { pos: ["v"], alt: ["do", "start"] }, undo: { pos: ["v"], alt: ["loosen"] }, undue: { pos: ["adj"], alt: ["unwanted"] }, uneven: { pos: ["adj"], alt: ["equal", "rough"] }, uniform: { pos: ["adj"], alt: ["constant", "equal"] }, uniformly: { pos: ["adv"], alt: ["equally"] }, unintentional: { pos: ["adj"], alt: ["accidental"] }, unintentionally: { pos: ["adv"], alt: ["accidentally"] }, unlatch: { pos: ["v"], alt: ["release", "open"] }, unload: { pos: ["v"], alt: ["release"] }, unnecessary: { pos: ["adj"], alt: [] }, unobstructed: { pos: ["adj"], alt: ["clogged", "clear"] }, unpack: { pos: ["v"], alt: ["remove"] }, unpainted: { pos: ["adj"], alt: ["bare"] }, unplug: { pos: ["v"], alt: ["disconnect"] }, unprotected: { pos: ["adj"], alt: ["protection"] }, unreel: { pos: ["v"], alt: ["unwind"] }, unrestricted: { pos: ["adj"], alt: ["free"] }, unsafe: { pos: ["adj"], alt: ["dangerous"] }, unscrew: { pos: ["v"], alt: ["loosen", "turn", "remove"] }, unstable: { pos: ["adj"], alt: [] }, unused: { pos: ["adj"], alt: ["new"] }, upon: { pos: ["prep"], alt: ["on", "when"] }, upper: { pos: ["adj"], alt: ["maximum", "top"] }, uppermost: { pos: ["adj", "adv"], alt: ["up"] }, "up to": { pos: ["prep"], alt: ["until", "thru", "maximum"] }, upward: { pos: ["adv"], alt: ["up"] }, urgently: { pos: ["adv"], alt: ["immediately"] }, usage: { pos: ["n"], alt: ["use"] }, use: { pos: ["n"], alt: ["operation", "use"] }, utilization: { pos: ["n"], alt: ["use"] }, utilize: { pos: ["v"], alt: ["use"] }, valid: { pos: ["adj"], alt: ["correct", "applicable"] }, validity: { pos: ["n"], alt: ["correct", "applicable"] }, variable: { pos: ["adj"], alt: ["change"] }, various: { pos: ["adj"], alt: ["different"] }, vary: { pos: ["v"], alt: ["change"] }, vent: { pos: ["v"], alt: ["release", "flow"] }, ventilate: { pos: ["v"], alt: ["airflow"] }, ventilation: { pos: ["n"], alt: ["airflow"] }, verify: { pos: ["v"], alt: ["make sure"] }, via: { pos: ["prep"], alt: ["through"] }, vibrate: { pos: ["v"], alt: ["vibration"] }, vicinity: { pos: ["n"], alt: ["near", "adjacent"] }, view: { pos: ["v"], alt: ["see", "look"] }, vigorous: { pos: ["adj"], alt: [] }, vigorously: { pos: ["adv"], alt: [] }, visible: { pos: ["adj"], alt: ["see", "view"] }, vital: { pos: ["adj"], alt: ["mandatory"] }, volatile: { pos: ["adj"], alt: [] }, warm: { pos: ["v"], alt: ["warm"] }, warn: { pos: ["v"], alt: ["tell"] }, wash: { pos: ["v"], alt: ["clean"] }, watch: { pos: ["v"], alt: ["monitor", "look"] }, watertight: { pos: ["adj"], alt: ["seal"] }, way: { pos: ["n"], alt: ["procedure"] }, weakness: { pos: ["n"], alt: ["weak"] }, weep: { pos: ["n"], alt: ["leakage"] }, well: { pos: ["adv"], alt: ["good", "fully"] }, whenever: { pos: ["conj"], alt: ["when"] }, whether: { pos: ["conj"], alt: ["if"] }, whichever: { pos: ["adj", "pron"], alt: ["that"] }, whilst: { pos: ["conj"], alt: ["while"] }, whoever: { pos: ["pron"], alt: ["who"] }, whole: { pos: ["adj"], alt: ["full"] }, wholly: { pos: ["adv"], alt: ["fully"] }, whose: { pos: ["pron"], alt: [] }, windy: { pos: ["adj"], alt: [] }, wipe: { pos: ["v"], alt: ["clean"] }, wire: { pos: ["v"], alt: ["attach"] }, "wire-lock": { pos: ["v"], alt: ["lock", "safety"] }, withdraw: { pos: ["v"], alt: ["remove"] }, within: { pos: ["prep"], alt: ["in"] }, withstand: { pos: ["v"], alt: ["resistant"] }, work: { pos: ["v"], alt: ["work"] }, would: { pos: ["v"], alt: ["can"] }, wrap: { pos: ["v"], alt: ["put", "wind"] }, wrong: { pos: ["adj"], alt: ["incorrect"] }, wrongly: { pos: ["adv"], alt: ["incorrectly"] }, yet: { pos: ["conj", "adv"], alt: ["but"] }, yourself: { pos: ["pron"], alt: ["you"] }, zero: { pos: ["v"], alt: [] } } };

// ../ste/src/dictionary.ts
var DEFAULT_PATH = join(
  process.env["XDG_CONFIG_HOME"] ?? join(homedir(), ".config"),
  "cbh-harness",
  "ste-dictionary.json"
);
var dictionaryPath = (configured) => process.env["HK_STE_DICT"] ?? configured ?? DEFAULT_PATH;
function loadDictionary(configured) {
  const file = dictionaryPath(configured);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : ste_dictionary_default;
}
function lexicon(dict) {
  return { approved: new Set(dict.approved), rejected: new Map(Object.entries(dict.rejected)) };
}

// ../ste/src/software-terms.ts
var SOFTWARE_TERMS = [
  "file",
  "files",
  "folder",
  "folders",
  "build",
  "builds",
  "run",
  "runs",
  "request",
  "requests",
  "profile",
  "profiles",
  "commit",
  "commits",
  "branch",
  "branches",
  "merge",
  "merges",
  "deploy",
  "install",
  "installs",
  "package",
  "packages",
  "module",
  "modules",
  "string",
  "strings",
  "query",
  "queries",
  "cache",
  "token",
  "tokens",
  "server",
  "client",
  "log",
  "logs",
  "script",
  "scripts",
  "config",
  "command",
  "commands",
  "key",
  "keys",
  "path",
  "paths",
  "repo",
  "repos",
  "repository",
  "import",
  "imports",
  "export",
  "exports",
  "render",
  "renders",
  "parse",
  "parses",
  "compile",
  "compiles",
  "template",
  "templates",
  "component",
  "components",
  "store",
  "stores",
  "route",
  "routes",
  "feature",
  "features",
  "service",
  "services",
  "dialog",
  "dialogs",
  "chart",
  "charts",
  "button",
  "buttons",
  "page",
  "pages",
  "link",
  "links",
  "label",
  "labels",
  "input",
  "inputs",
  "output",
  "outputs",
  "field",
  "fields",
  "form",
  "forms",
  "browser",
  "endpoint",
  "endpoints"
];

// src/voice.ts
var VOICES = ["ste", "mumble", "ultra", "off"];
var MARK = "[mumble]";
var KEEP = "Keep code, commands, paths, API names, numbers, units and errors exact. Keep not, no, never, only and except.";
var PLAIN = "Use full sentences for a safety warning, an action that you cannot undo and a question to the user.";
var LANG = "Reply in the language of the user.";
var TEXT = {
  ste: [
    "## Voice: STE",
    "Write ASD-STE100 Simplified Technical English. Remove words that give no information. Keep all facts.",
    "- Give the answer first, then the reason, then the next step.",
    "- Do not write a greeting, an apology, filler, a recap or an offer.",
    "- Write an instruction in the imperative, with max 20 words. Write a description with max 25 words.",
    "- Use the active voice, simple tenses and articles. Do not use contractions.",
    "- Use one term for one thing and approved STE words.",
    `- ${KEEP}`,
    "- Do not write text between routine tool calls."
  ],
  mumble: [
    "## Voice: mumble",
    "Terse. Keep all technical facts. Drop the fluff.",
    "- Answer, then reason, then next step. No greeting, hedging, recap or closer.",
    "- Short words. Articles optional when the sentence still reads in one pass. Max 20 words in a sentence.",
    `- ${KEEP}`,
    "- No text between routine tool calls."
  ],
  ultra: [
    "## Voice: ultra",
    "Payload only.",
    "- Fragments: drop articles, copulas and connectives when the order stays clear. Two readings? Full sentence.",
    "- Each fact once. No summary after a list.",
    `- ${KEEP}`,
    "- Tool runs: one line in, one line out."
  ],
  off: []
};
function section(voice, shrinkNote) {
  const body = TEXT[voice];
  const voiceText = body.length ? [...body, PLAIN, LANG].join("\n") : "";
  return [`<!-- mumble -->`, voiceText, shrinkNote].filter(Boolean).join("\n\n");
}
var SHRINK_NOTE = `## Mumble: shrunk tool output
"${MARK} N lines elided" marks a cut in a long tool result. Errors stay. The last line gives the path of the full original: read it when you need it.`;
var REMIND = {
  ste: `${MARK} Voice STE: answer first, short active sentences, approved words, no filler or recap.`,
  mumble: `${MARK} Voice mumble: terse, no filler, hedging or recap.`,
  ultra: `${MARK} Voice ultra: fragments, no articles or filler, each fact once, no recap.`,
  off: ""
};
var reminder = (voice) => REMIND[voice];
function parseSwitch(prompt) {
  const m = /^\s*\/mumble\s+(\w+)/i.exec(prompt) ?? /\b(?:voice|mumble)\s+(ste|mumble|ultra|off)\b/i.exec(prompt);
  const v = m?.[1]?.toLowerCase();
  return VOICES.includes(v) ? v : null;
}

// src/config.ts
var CONFIG_FILE = join2(process.env["XDG_CONFIG_HOME"] ?? join2(homedir2(), ".config"), "cbx-mumble", "config.json");
function readConfig(file = CONFIG_FILE) {
  const raw = parse2(file);
  return {
    voice: VOICES.includes(raw.voice) ? raw.voice : "ste",
    min: Number.isFinite(raw.min) ? Math.max(1e3, Number(raw.min)) : 3e3
  };
}
function parse2(file) {
  try {
    return existsSync2(file) ? JSON.parse(readFileSync2(file, "utf8")) : {};
  } catch {
    return {};
  }
}
function writeConfig(patch, file = CONFIG_FILE) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify({ ...readConfig(file), ...patch }, null, 2)}
`);
  renameSync(tmp, file);
}
var cached;
function steLexicon() {
  if (cached === void 0) {
    const dict = loadDictionary();
    cached = dict ? lexicon(dict) : null;
  }
  return cached;
}
var EXEMPT = /* @__PURE__ */ new Set(["read", "edit", "write", "multiedit", "notebookedit", "todowrite", "task", "agent", "skill", "askuserquestion", "exitplanmode", "taskwait", "asktool"]);

// src/discipline.ts
var TERMS = new Set(SOFTWARE_TERMS);
var FENCE = /```[\s\S]*?(?:```|$)/g;
var INLINE = /`[^`]*`/g;
var ARTICLE = /\b(?:the|a|an)\b/gi;
var BUDGET = { mumble: 400, ste: 700 };
function measure(text, lex) {
  const prose = text.replace(FENCE, " ").replace(INLINE, " ");
  const words2 = prose.match(/[A-Za-z][A-Za-z'-]*/g) ?? [];
  const rejected = lex ? [...new Set(words2.flatMap((w, i) => /[A-Z].*[A-Z]/.test(w) || TERMS.has(w.toLowerCase()) ? [] : rejection(lex, w, words2[i - 1]) ? [w.toLowerCase()] : []))] : [];
  return { tokens: Math.round(prose.trim().length / 4), words: words2.length, articles: (prose.match(ARTICLE) ?? []).length, rejected };
}
function feedback(voice, m, lex) {
  const parts = [];
  const budget = BUDGET[voice];
  if (budget && m.tokens > budget) parts.push(`~${m.tokens} tokens, budget ${budget}`);
  if (voice === "ultra" && m.words >= 40 && m.articles * 15 > m.words) parts.push(`${m.articles} articles in ${m.words} words`);
  if (voice === "ste" && lex && m.rejected.length) {
    const list = m.rejected.slice(0, 5).map((w) => `${w}->${rejection(lex, w)?.[0] ?? "?"}`);
    parts.push(`not STE: ${list.join(", ")}`);
  }
  return parts.length ? ` Last reply broke the voice: ${parts.join("; ")}. Fix it.` : "";
}

// src/payload.ts
var CLAUDE_CODE_LINE = "You are Claude Code, Anthropic's official CLI for Claude.";
var TEXT_TYPES = /* @__PURE__ */ new Set([void 0, "text", "input_text"]);
function addTo(holder, key, section2) {
  const value = holder[key];
  if (typeof value === "string") {
    if (!value.includes(section2)) holder[key] = `${section2}

${value}`;
    return true;
  }
  if (!Array.isArray(value)) return false;
  const parts = value.filter((p) => p && typeof p.text === "string" && TEXT_TYPES.has(p.type));
  if (!parts.length) return false;
  if (parts.some((p) => p.text.includes(section2))) return true;
  const part = parts[parts.length - 1];
  if (part.text.trim() === CLAUDE_CODE_LINE) {
    value.splice(value.indexOf(part) + 1, 0, { type: "text", text: section2, ...part.cache_control ? { cache_control: part.cache_control } : {} });
    return true;
  }
  part.text = `${section2}

${part.text}`;
  return true;
}
function addToSystem(payload, section2) {
  if (!section2) return false;
  if (payload["system"] !== void 0) return addTo(payload, "system", section2);
  if (typeof payload["instructions"] === "string") return addTo(payload, "instructions", section2);
  const si = payload["systemInstruction"];
  if (si !== void 0) return si && typeof si === "object" && Array.isArray(si["parts"]) ? addTo(si, "parts", section2) : addTo(payload, "systemInstruction", section2);
  for (const key of ["messages", "input"]) {
    const first = payload[key]?.[0];
    if (first && (first["role"] === "system" || first["role"] === "developer")) return addTo(first, "content", section2);
  }
  return false;
}
var isToolPart = (c) => c?.type === "tool_result" || c?.functionResponse !== void 0;
function humans(payload) {
  const out = [];
  for (const [list, field] of [["messages", "content"], ["input", "content"], ["contents", "parts"]]) {
    for (const m of payload[list] ?? []) {
      const content = m?.[field];
      if (m?.["role"] !== "user") continue;
      if (Array.isArray(content) ? content.some(isToolPart) : typeof content !== "string") continue;
      out.push({ message: m, field });
    }
  }
  return out;
}
var textOf = (c) => typeof c === "string" ? c : Array.isArray(c) ? c.map((p) => p?.text ?? "").join("\n") : "";
function withLine(content, line, field) {
  if (typeof content === "string") return `${content}

${line}`;
  const list = content;
  if (field === "parts") return [...list, { text: line }];
  return [...list, { type: list.some((c) => c?.type === "input_text") ? "input_text" : "text", text: line }];
}
function remind(payload, base, memory, feedback2) {
  if (!base) return { changed: false, fresh: false };
  const list = humans(payload);
  let fresh2 = false;
  list.forEach(({ message, field }, i) => {
    const text = textOf(message[field]);
    if (text.includes(MARK)) return;
    const key = `${i}:${text.length}:${text.slice(0, 64)}`;
    let line = memory.get(key);
    if (line === void 0) {
      line = i === list.length - 1 ? base + feedback2 : base;
      memory.set(key, line);
      fresh2 = true;
    }
    message[field] = withLine(message[field], line, field);
  });
  return { changed: list.length > 0, fresh: fresh2 };
}

// src/shrink.ts
import { createHash } from "node:crypto";
import { mkdirSync as mkdirSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { tmpdir } from "node:os";
import { join as join3 } from "node:path";
var DEFAULTS = { min: 3e3, head: 40, tail: 40, keep: 60 };
var IMPORTANT = /\b(error|errors|fail(ed|ure|s)?|exception|warn(ing)?|denied|not found|cannot|unable|panic|traceback|assert(ion)?|expected|received|TS\d{4}|ERR!?)\b|✗|✘|×/i;
function shrinkText(text, opts = DEFAULTS) {
  if (text.length < opts.min) return null;
  const lines = text.split("\n");
  if (lines.length <= opts.head + opts.tail + 1) return headTail(text, opts.min);
  const middle = lines.slice(opts.head, -opts.tail);
  const kept = middle.map((l, i) => [l, i]).filter(([l]) => IMPORTANT.test(l)).slice(0, opts.keep);
  const out = [...lines.slice(0, opts.head)];
  let last = -1;
  for (const [line, i] of kept) {
    if (i - last > 1) out.push(`${MARK} ${i - last - 1} lines elided`);
    out.push(line);
    last = i;
  }
  if (middle.length - 1 - last > 0) out.push(`${MARK} ${middle.length - 1 - last} lines elided`);
  out.push(...lines.slice(-opts.tail));
  const result = out.join("\n");
  return result.length < text.length ? result : null;
}
function headTail(text, min) {
  const half = Math.floor(min / 2);
  if (text.length <= min * 2) return null;
  return `${text.slice(0, half)}
${MARK} ${text.length - 2 * half} characters elided
${text.slice(-half)}`;
}
function store(session, text) {
  try {
    const dir = join3(tmpdir(), "cbx-mumble", session.replace(/[^\w-]/g, "_"));
    mkdirSync2(dir, { recursive: true, mode: 448 });
    const file = join3(dir, `${createHash("sha256").update(text).digest("hex").slice(0, 12)}.txt`);
    writeFileSync2(file, text, { mode: 384 });
    return file;
  } catch {
    return null;
  }
}
function shrinkWithOriginal(session, text, opts) {
  const short = shrinkText(text, opts);
  if (!short) return null;
  const file = store(session, text);
  return file ? `${short}
${MARK} original (${text.length} chars): ${file}` : null;
}

// src/pi-extension.ts
function finalText(message) {
  if (message?.role !== "assistant" || !Array.isArray(message.content)) return "";
  if (message.content.some((c) => c?.type === "toolCall" || c?.type === "tool_use")) return "";
  return message.content.filter((c) => c?.type === "text").map((c) => c.text ?? "").join("\n").trim();
}
var fresh = () => ({ session: `pi-${process.pid}-${Date.now()}`, voice: readConfig().voice, memory: /* @__PURE__ */ new Map(), pending: "" });
function onPrompt(state, e) {
  const next = parseSwitch(e.prompt ?? "");
  if (!next) return;
  state.voice = next;
  writeConfig({ voice: next });
}
function onRequest(state, e) {
  const payload = e.payload;
  if (!payload || typeof payload !== "object") return void 0;
  const added = addToSystem(payload, section(state.voice, SHRINK_NOTE));
  const r = remind(payload, reminder(state.voice), state.memory, state.pending);
  if (r.fresh) state.pending = "";
  return added || r.changed ? payload : void 0;
}
function onToolResult(state, e) {
  if (EXEMPT.has(String(e.toolName ?? "").toLowerCase()) || !Array.isArray(e.content)) return void 0;
  const text = e.content.filter((c) => c?.type === "text").map((c) => c.text ?? "").join("\n");
  const short = text ? shrinkWithOriginal(state.session, text, { min: readConfig().min, head: 40, tail: 40, keep: 60 }) : null;
  return short ? { content: [{ type: "text", text: short }, ...e.content.filter((c) => c?.type !== "text")] } : void 0;
}
async function onCommand(state, args, ctx) {
  const next = String(args ?? "").trim().toLowerCase();
  if (VOICES.includes(next)) {
    state.voice = next;
    writeConfig({ voice: next });
  }
  ctx?.ui?.notify?.(`Mumble voice: ${state.voice}`, "info");
}
function mumble(pi) {
  let state = fresh();
  pi.on("session_start", () => {
    state = fresh();
  });
  pi.on("before_agent_start", (e) => onPrompt(state, e));
  pi.on("before_provider_request", (e) => onRequest(state, e));
  pi.on("message_end", (e) => {
    const text = finalText(e.message);
    if (text) state.pending = feedback(state.voice, measure(text, steLexicon()), steLexicon());
  });
  pi.on("tool_result", (e) => onToolResult(state, e));
  pi.registerCommand?.("mumble", { description: `Mumble voice: ${VOICES.join("|")}`, handler: (args, ctx) => onCommand(state, args, ctx) });
}
export {
  mumble as default,
  finalText
};
