import { describe, expect, it } from "vitest";
import { can, type Actor } from "@/server/auth/can";

const E1 = "11111111-1111-1111-1111-111111111111";
const E2 = "22222222-2222-2222-2222-222222222222";

describe("can()", () => {
  const organizer: Actor = { userId: "u1", roles: [{ role: "organizer", eventId: E1 }] };
  it("rol yalnızca kendi etkinliğinde geçerli (AT-07 temeli)", () => {
    expect(can(organizer, "application.read", { eventId: E1 })).toBe(true);
    expect(can(organizer, "application.read", { eventId: E2 })).toBe(false);
  });
  it("sahibi kendi kaydını okur, başkasınınkini okuyamaz (AT-18 temeli)", () => {
    const instructor: Actor = { userId: "u2", roles: [{ role: "instructor", eventId: E1 }] };
    expect(can(instructor, "payout.read", { eventId: E1, ownerId: "u2" })).toBe(true);
    expect(can(instructor, "payout.read", { eventId: E1, ownerId: "u3" })).toBe(false);
  });
  it("oturumsuz kullanıcı hiçbir şey yapamaz", () => {
    expect(can(null, "event.read_private", { eventId: E1 })).toBe(false);
  });
  it("global admin her etkinlikte sistem işlemi yapar", () => {
    expect(can({ userId: "a", roles: [{ role: "admin", eventId: null }] }, "system.manage", { eventId: E2 })).toBe(true);
  });
});
