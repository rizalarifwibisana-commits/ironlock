package com.ironlock.app.engine

import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.*

data class PrayerTimes(
    val subuhMinute: Int,
    val dzuhurMinute: Int,
    val asharMinute: Int,
    val maghribMinute: Int,
    val isyaMinute: Int
)

data class CityPreset(
    val name: String,
    val lat: Double,
    val lon: Double,
    val tzHours: Double
)

object PrayerTimeCalculator {
    val cities = listOf(
        CityPreset("Jakarta", -6.2088, 106.8456, 7.0),
        CityPreset("Bandung", -6.9175, 107.6191, 7.0),
        CityPreset("Surabaya", -7.2575, 112.7521, 7.0),
        CityPreset("Yogyakarta", -7.7956, 110.3695, 7.0),
        CityPreset("Semarang", -6.9667, 110.4167, 7.0),
        CityPreset("Medan", 3.5952, 98.6722, 7.0),
        CityPreset("Denpasar", -8.6705, 115.2126, 8.0),
        CityPreset("Makassar", -5.1477, 119.4327, 8.0)
    )

    // Kemenag RI standard: Fajr 20 deg, Isha 18 deg, Asr Shafi'i (factor = 1)
    fun calculate(date: LocalDate, lat: Double, lon: Double, tzHours: Double = 7.0): PrayerTimes {
        val jd = julianDate(date.year, date.monthValue, date.dayOfMonth) - lon / (15.0 * 24.0)
        val d = jd - 2451545.0
        val g = Math.toRadians(fixAngle(357.529 + 0.98560028 * d))
        val q = fixAngle(280.459 + 0.98564736 * d)
        val l = Math.toRadians(fixAngle(q + 1.915 * sin(g) + 0.020 * sin(2 * g)))

        val e = Math.toRadians(23.439 - 0.00000036 * d)
        val ra = Math.toDegrees(atan2(cos(e) * sin(l), cos(l))) / 15.0
        val decl = asin(sin(e) * sin(l))
        val eqTime = q / 15.0 - fixHour(ra)

        val dhuhrHours = fixHour(12.0 + tzHours - lon / 15.0 - eqTime)
        val subuhHours = dhuhrHours - sunAngleTime(20.0, lat, decl)
        val asharHours = dhuhrHours + asrTime(1.0, lat, decl)
        val maghribHours = dhuhrHours + sunAngleTime(0.833, lat, decl)
        val isyaHours = dhuhrHours + sunAngleTime(18.0, lat, decl)

        // +2 min ihtiyat (safety margin) as commonly used in Kemenag schedules
        return PrayerTimes(
            subuhMinute = toMinute(subuhHours) + 2,
            dzuhurMinute = toMinute(dhuhrHours) + 2,
            asharMinute = toMinute(asharHours) + 2,
            maghribMinute = toMinute(maghribHours) + 2,
            isyaMinute = toMinute(isyaHours) + 2
        )
    }

    private fun sunAngleTime(angleDeg: Double, latDeg: Double, declRad: Double): Double {
        val latRad = Math.toRadians(latDeg)
        val num = -sin(Math.toRadians(angleDeg)) - sin(latRad) * sin(declRad)
        val den = cos(latRad) * cos(declRad)
        val cosVal = (num / den).coerceIn(-1.0, 1.0)
        return Math.toDegrees(acos(cosVal)) / 15.0
    }

    private fun asrTime(factor: Double, latDeg: Double, declRad: Double): Double {
        val latRad = Math.toRadians(latDeg)
        val angleRad = atan(1.0 / (factor + tan(abs(latRad - declRad))))
        val num = sin(angleRad) - sin(latRad) * sin(declRad)
        val den = cos(latRad) * cos(declRad)
        val cosVal = (num / den).coerceIn(-1.0, 1.0)
        return Math.toDegrees(acos(cosVal)) / 15.0
    }

    private fun julianDate(year: Int, month: Int, day: Int): Double {
        var y = year
        var m = month
        if (m <= 2) {
            y -= 1
            m += 12
        }
        val a = floor(y / 100.0)
        val b = 2 - a + floor(a / 4.0)
        return floor(365.25 * (y + 4716)) + floor(30.6001 * (m + 1)) + day + b - 1524.5
    }

    private fun fixAngle(a: Double): Double {
        var res = a % 360.0
        if (res < 0) res += 360.0
        return res
    }

    private fun fixHour(a: Double): Double {
        var res = a % 24.0
        if (res < 0) res += 24.0
        return res
    }

    private fun toMinute(hours: Double): Int = (hours * 60.0).roundToInt().coerceIn(0, 1439)

    fun formatMinute(minute: Int): String {
        val m = minute.coerceIn(0, 1439)
        return "%02d:%02d".format(m / 60, m % 60)
    }

    fun todayKey(): String = LocalDate.now(ZoneId.of("Asia/Jakarta")).toString()
}
