// "One thing worth doing next month": plain fixed rules over the month's numbers, no AI. The first rule that applies wins.

const value = (data, id) => data.facts?.[id]?.value;

export function nextThing(data) {
  const accessibility = value(data, "speed.accessibility");
  if (typeof accessibility === "number" && accessibility < 100) return "Let me fix the accessibility items the checks found.";
  const owner = value(data, "changes.owner");
  if (owner === 0 && data.editMode === true) return "Try changing one photo or headline by tapping; it takes a minute.";
  const contact = value(data, "count.contact");
  const visits = value(data, "visits.total");
  if (contact === 0 && typeof visits === "number" && visits > 0) return "Check that the contact page is easy to find from Home.";
  return "Nothing needs your attention this month.";
}
