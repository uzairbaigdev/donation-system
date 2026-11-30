import assert from "node:assert/strict";
import { getInquiryRouteMapCoordinates } from "../lib/inquiry-route-map-data";

assert.deepEqual(getInquiryRouteMapCoordinates(24.86, 67.0), [67.0, 24.86]);
assert.deepEqual(getInquiryRouteMapCoordinates("24.86", "67.0"), [67.0, 24.86]);
assert.deepEqual(getInquiryRouteMapCoordinates(0, 0), [0, 0]);
for (const [latitude, longitude] of [
  [null, 67], [24, null], [undefined, 67], [24, undefined], ["", 67], ["   ", 67], ["Infinity", 67], [true, 67], [[24], 67], [24, -181], [91, 67],
] as const) {
  assert.equal(getInquiryRouteMapCoordinates(latitude, longitude), null);
}

console.log("PASS Inquiry Officer route coordinates normalize to [longitude, latitude] and invalid/null values are skipped.");
