/*
 * Where the sun is in the sky, for a time and place. The standard low-precision
 * formulas (as in the Astronomical Almanac, and the SunCalc library): good to a
 * fraction of a degree, plenty for lighting a map.
 */

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;

export type SunPosition = {
  /** Degrees above the horizon; negative once the sun has set. */
  altitude: number;
  /** Compass bearing of the sun in degrees: 0 north, 90 east, 180 south. */
  azimuth: number;
};

export function sunPosition(date: Date, latitude: number, longitude: number): SunPosition {
  const days = date.valueOf() / DAY_MS - 0.5 + J1970 - J2000;
  const meanAnomaly = RAD * (357.5291 + 0.98560028 * days);
  const centre = RAD * (1.9148 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly) + 0.0003 * Math.sin(3 * meanAnomaly));
  const eclipticLongitude = meanAnomaly + centre + RAD * 102.9372 + Math.PI;
  const declination = Math.asin(Math.sin(OBLIQUITY) * Math.sin(eclipticLongitude));
  const rightAscension = Math.atan2(Math.sin(eclipticLongitude) * Math.cos(OBLIQUITY), Math.cos(eclipticLongitude));
  const siderealTime = RAD * (280.16 + 360.9856235 * days) + RAD * longitude;
  const hourAngle = siderealTime - rightAscension;
  const phi = RAD * latitude;

  const altitude = Math.asin(
    Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle),
  );
  // Measured from south towards west; turned into a compass bearing below.
  const fromSouth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi),
  );
  return { altitude: altitude / RAD, azimuth: (fromSouth / RAD + 180 + 360) % 360 };
}
