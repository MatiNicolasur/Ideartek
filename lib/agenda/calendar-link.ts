/** Enlace para agregar la reunión al calendario del visitante. */
export function googleCalendarLink(input: {
  title: string;
  details: string;
  location: string;
  start: number;
  end: number;
}): string {
  const stamp = (instant: number) => new Date(instant).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    details: input.details,
    location: input.location,
    dates: `${stamp(input.start)}/${stamp(input.end)}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
