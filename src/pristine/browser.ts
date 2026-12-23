// What the owner's editor and the demo use of the pristine rules, as their one variable HLPristine (scripts/shared-rules.mjs). The
// Worker imports the files below themselves.
import { isEmail, isPhone } from "../settings/business-facts.ts";
import { fitWarning } from "./fit.ts";
import { checkable } from "./links.ts";
import { tidyWords, wordsWarnings } from "./words.ts";

export { checkable, fitWarning, isEmail, isPhone, tidyWords, wordsWarnings };
