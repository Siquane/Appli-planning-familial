import { describe, expect, it } from "vitest";
import { onDays, splitDays } from "../../src/lib/multiDay";
import { renderSharePage } from "../../src/lib/sharePage";

// Du jeudi 31 déc. 9 h au samedi 2 janv. 18 h.
const trip = { title: "Nouvel An", category: "Loisirs", location: "", appointmentDate: "2026-12-31" as string | null, weekday: 3, time: "09:00", duration: 2 * 1440 + 540 };

describe("appointments over several days", () => {
  it("gives one part per day", () => {
    expect(splitDays(trip).map((t) => [t.appointmentDate, t.weekday, t.time, t.duration])).toEqual([
      ["2026-12-31", 3, "09:00", 900],
      ["2027-01-01", 4, "00:00", 1440],
      ["2027-01-02", 5, "00:00", 1080],
    ]);
    expect(splitDays({ ...trip, time: "20:00", duration: 240 })).toHaveLength(1);
    expect(splitDays({ ...trip, appointmentDate: null })).toHaveLength(1);
  });

  it("keeps only the parts of the days asked", () => {
    expect(onDays([trip], "2027-01-02", "2027-01-08")).toHaveLength(1);
    expect(onDays([trip], "2027-01-03", "2027-01-08")).toEqual([]);
  });

  it("shows start, middle and end on the shared page", () => {
    const html = renderSharePage({ memberName: "Jules", week: "2026-12-28", today: "2026-12-28", tasks: splitDays(trip), selfPath: "/x" });
    expect(html.match(/Nouvel An/g)).toHaveLength(3);
    expect(html).toContain("09:00<small>début</small>");
    expect(html).toContain("Jour 2<small>sur 3</small>");
    expect(html).toContain("18:00<small>fin</small>");
  });
});
