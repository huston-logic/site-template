// The Format layer of the demo (build 13), put in at /*HL_FORMAT*/: the owner's layer draws the row and the words; here the tab's own
// check of a text is made the Worker's: only the field's marks, new lines where it takes them, and the words a visitor reads counted.
export const TRY_IT_FORMAT_SCRIPT = String.raw`  var fmBaseCheck = tryCheck;
  tryCheck = function (field, value) {
    if (field.kind !== "text" || typeof value !== "string" || !field.format) return fmBaseCheck(field, value);
    var problems = value === field.value ? [] : HLMarks.markProblems(value, field.format, function () { return null; });
    if (problems.length > 0) return { problems: problems };
    var checked = fmBaseCheck(field, HLMarks.plainText(value, field.format).replace(/\n/g, " "));
    return checked.problems || checked.value === "" ? checked : { value: value };
  };
`;
