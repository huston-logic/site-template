// What the owner's editor and the demo use of the pristine rules, as their one variable HLPristine (scripts/shared-rules.mjs). The
// Worker imports the files below themselves.
import { isEmail, isPhone } from "../settings/business-facts.ts";
import { exampleWarnings, nameOnlyWarning } from "./example.ts";
import { fitWarning } from "./fit.ts";
import { checkable } from "./links.ts";
import { tidyWords, wordsWarnings } from "./words.ts";

export { checkable, exampleWarnings, fitWarning, isEmail, isPhone, nameOnlyWarning, tidyWords, wordsWarnings };
