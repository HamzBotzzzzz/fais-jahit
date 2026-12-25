package id.faisjahit.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class CoreTest {
    private fun order(
        status: String = "PENDING", method: String = "antar",
        price: Int? = null, fee: Int? = null, approved: Boolean? = null,
        createdAt: String = "2026-12-25T03:00:00Z"
    ) = Order(
        id = "id-1", orderNumber = "FJ-00001", customerName = "Ilham",
        whatsapp = "6288102336385", clothingType = "Jaket", alterationType = "Ganti resleting",
        quantity = 1, description = "", pickupMethod = method, pickupAddress = "",
        pickupVillage = "", pickupNotes = "", mapsLink = "", status = status,
        price = price, pickupFee = fee, estimatedCompletion = null,
        priceApproved = approved, cancellationRequested = false, rejectionReason = "",
        cancelReason = "", adminNoteVisible = "", paid = false,
        images = emptyList(), history = emptyList(), createdAt = createdAt
    )

    @Test fun whatsappNormalization() {
        assertEquals("6281234567890", normalizeWhatsapp("0812-3456-7890"))
        assertEquals("6281234567890", normalizeWhatsapp("+62 812 3456 7890"))
        assertEquals("6281234567890", normalizeWhatsapp("81234567890"))
        assertNull(normalizeWhatsapp("0215551234"))
        assertNull(normalizeWhatsapp("08123"))
        assertNull(normalizeWhatsapp(""))
    }

    @Test fun stepperPendingAntar() {
        val steps = stepperFor(order("PENDING", "antar"))
        assertEquals(1, steps[0].state)
        assertEquals("Pakaian diantar ke workshop", steps[2].label)
        assertTrue(steps.drop(1).all { it.state == 0 })
    }

    @Test fun stepperInProgressJemput() {
        val steps = stepperFor(order("IN_PROGRESS", "jemput"))
        assertEquals("Pakaian dijemput", steps[2].label)
        assertEquals(2, steps[0].state); assertEquals(2, steps[3].state)
        assertEquals(1, steps[4].state); assertEquals(0, steps[5].state)
    }

    @Test fun stepperCompletedAndRejected() {
        assertTrue(stepperFor(order("COMPLETED")).all { it.state == 2 })
        val rej = stepperFor(order("REJECTED"))
        assertEquals("Ditolak admin", rej.last().label)
        assertEquals(1, rej.last().state)
    }

    @Test fun nextActionPerStatus() {
        assertEquals("ACCEPTED", nextAdminAction(order("PENDING"))!!.toStatus)
        assertTrue(nextAdminAction(order("PENDING"))!!.needsPriceForm)
        assertEquals("WAITING_FOR_PICKUP",
            nextAdminAction(order("ACCEPTED", "jemput", price = 25000, fee = 2000, approved = true))!!.toStatus)
        assertEquals("WAITING_FOR_DROPOFF",
            nextAdminAction(order("ACCEPTED", "antar", price = 25000, fee = 0, approved = true))!!.toStatus)
        assertEquals("ITEM_RECEIVED",
            nextAdminAction(order("WAITING_FOR_PICKUP", "jemput", price = 25000, approved = true))!!.toStatus)
        assertEquals("IN_PROGRESS", nextAdminAction(order("ITEM_RECEIVED", price = 25000, approved = true))!!.toStatus)
        assertEquals("READY", nextAdminAction(order("IN_PROGRESS"))!!.toStatus)
        assertEquals("SHIPPING", nextAdminAction(order("READY"))!!.toStatus)
        assertEquals("COMPLETED", nextAdminAction(order("SHIPPING"))!!.toStatus)
        assertNull(nextAdminAction(order("COMPLETED")))
        assertNull(nextAdminAction(order("CANCELLED")))
    }

    @Test fun priceApprovalGateBlocksAdvance() {
        // Bug deadlock: harga ditentukan, customer belum setuju -> TIDAK ada aksi lanjut.
        assertNull(nextAdminAction(order("ACCEPTED", "jemput", price = 25000, fee = 2000, approved = null)))
        assertNull(nextAdminAction(order("ACCEPTED", "antar", price = 25000, fee = 0, approved = null)))
        assertNull(nextAdminAction(order("ACCEPTED", "antar", price = 25000, fee = 0, approved = false)))
        // Order terlanjur lanjut ke WAITING_* sebelum setuju -> tetap tidak bisa lanjut lagi.
        assertNull(nextAdminAction(order("WAITING_FOR_PICKUP", "jemput", price = 25000, approved = null)))
        assertNull(nextAdminAction(order("WAITING_FOR_DROPOFF", "antar", price = 25000, approved = null)))
        assertNull(nextAdminAction(order("ITEM_RECEIVED", "antar", price = 25000, approved = null)))
        // Setelah disetujui, aksi lanjut muncul.
        assertEquals("WAITING_FOR_PICKUP",
            nextAdminAction(order("ACCEPTED", "jemput", price = 25000, fee = 2000, approved = true))!!.toStatus)
        assertEquals("ITEM_RECEIVED",
            nextAdminAction(order("WAITING_FOR_DROPOFF", "antar", price = 25000, approved = true))!!.toStatus)
    }

    @Test fun customerCanRespondPriceInWaitingStates() {
        // Jalur penyelamat: tombol setujui/tolak tetap tampil di WAITING_*.
        assertTrue(customerCanRespondPrice(order("ACCEPTED", price = 25000, approved = null)))
        assertTrue(customerCanRespondPrice(order("WAITING_FOR_PICKUP", "jemput", price = 25000, approved = null)))
        assertTrue(customerCanRespondPrice(order("WAITING_FOR_DROPOFF", "antar", price = 25000, approved = null)))
        assertTrue(!customerCanRespondPrice(order("ACCEPTED", price = 25000, approved = true)))
        assertTrue(!customerCanRespondPrice(order("ACCEPTED", price = 25000, approved = false)))
        assertTrue(!customerCanRespondPrice(order("PENDING", price = null, approved = null)))
        assertTrue(!customerCanRespondPrice(order("IN_PROGRESS", price = 25000, approved = null)))
        assertTrue(waitingPriceApproval(order("WAITING_FOR_PICKUP", "jemput", price = 25000, approved = null)))
        val text = statusExplanation(order("WAITING_FOR_PICKUP", "jemput", price = 25000, fee = 2000, approved = null))
        assertTrue(text.contains("BELUM disetujui"))
    }

    @Test fun explanationAcceptedWaitingApproval() {
        val text = statusExplanation(order("ACCEPTED", "antar", price = 2000, fee = 0))
        assertTrue(text.contains("MENUNGGU CUSTOMER"))
        assertTrue(text.contains("Rp2.000"))
    }

    @Test fun acceptanceValidationInlineFields() {
        val bad = validateAcceptanceFields("jemput", null, 500, null)
        assertTrue(bad.containsKey("price"))
        assertTrue(bad.containsKey("pickupFee"))
        assertTrue(bad.containsKey("estimated"))
        assertTrue(validateAcceptanceFields("jemput", 25000, 3000, "2026-12-28").isEmpty())
        assertTrue(validateAcceptanceFields("jemput", 25000, 3001, "2026-12-28")
            .containsKey("pickupFee"))
        assertTrue(validateAcceptanceFields("antar", 25000, 0, "2026-12-28").isEmpty())
        assertTrue(validateAcceptanceFields("antar", 25000, 1000, "2026-12-28")
            .containsKey("pickupFee"))
    }

    @Test fun formatIdrAndDates() {
        assertEquals("Rp2.000", formatIDR(2000))
        assertEquals("Rp1.250.000", formatIDR(1250000))
        assertEquals("Belum ditentukan admin", formatIDR(null))
        // 03:00 UTC = 10:00 WIB
        assertEquals("25 Desember 2026 pukul 10.00 WIB",
            formatDateTimeJakarta("2026-12-25T03:00:00Z"))
        assertEquals("28 Desember 2026", formatDateJakarta("2026-12-28"))
    }

    @Test fun parseRpcOrderJson() {
        val json = """
        {"id":"abc","order_number":"FJ-00001","pickup_method":"antar","status":"COMPLETED",
         "price":2000,"pickup_fee":0,"estimated_completion":"2026-12-25",
         "price_approved":true,"cancellation_requested":false,"paid":true,
         "created_at":"2026-12-25T04:22:00Z","duplicate":false,
         "customers":{"full_name":"ilham","whatsapp":"6288102336385"},
         "order_items":[{"clothing_type":"Jaket","alteration_type":"Ganti resleting","quantity":1,"description":"ganti resleting"}],
         "order_images":[{"id":"i1","file_name":"a.jpg","storage_path":"x/y.jpg"}],
         "order_status_history":[{"from_status":null,"to_status":"PENDING","note":"Order diterima","actor":"customer","created_at":"2026-12-25T04:22:00Z"}]}
        """.trimIndent()
        val o = parseOrder(Json.parse(json))
        assertEquals("FJ-00001", o.orderNumber)
        assertEquals("ilham", o.customerName)
        assertEquals("Jaket", o.clothingType)
        assertEquals(2000, o.total)
        assertTrue(o.paid)
        assertEquals(1, o.images.size)
        assertEquals("PENDING", o.history[0].toStatus)
    }

    @Test fun jsonRoundTrip() {
        val payload = mapOf<String, Any?>(
            "p" to mapOf("customer_name" to "Budi \"A\"", "quantity" to 2,
                "image_paths" to listOf(mapOf("path" to "a/b.jpg", "name" to "b.jpg")),
                "price" to null, "ok" to true)
        )
        val back = Json.parse(Json.stringify(payload)).asMap()["p"].asMap()
        assertEquals("Budi \"A\"", back.str("customer_name"))
        assertEquals(2, back.intOrNull("quantity"))
        assertEquals("a/b.jpg", back["image_paths"].asList()[0].asMap().str("path"))
        assertNull(back["price"])
        assertTrue(back.bool("ok"))
    }

    @Test fun chartAggregationJakarta() {
        val today = LocalDate.of(2026, 12, 25)
        val orders = listOf(
            order(createdAt = "2026-12-25T16:30:00Z"), // 23:30 WIB 25 Des
            order(createdAt = "2026-12-25T17:30:00Z"), // 00:30 WIB 26 Des -> di luar rentang
            order(createdAt = "2026-12-19T03:00:00Z"), // 19 Des
            order(createdAt = "2026-12-18T03:00:00Z")  // di luar 7 hari
        )
        val days = ordersLast7Days(orders, today)
        assertEquals(7, days.size)
        assertEquals(1, days.first().count)  // 19 Des
        assertEquals(1, days.last().count)   // 25 Des
        assertTrue(days.last().isToday)
        assertEquals(0, days[1].count)
    }

    @Test fun statusGroupsAndRevenue() {
        val orders = listOf(order("PENDING"), order("ACCEPTED"), order("IN_PROGRESS"),
            order("COMPLETED"), order("COMPLETED"), order("CANCELLED"))
        val groups = ordersPerStatusGroup(orders).toMap()
        assertEquals(1, groups["Menunggu"])
        assertEquals(2, groups["Selesai"])
        assertEquals(1, groups["Ditolak / Batal"])
        val payments = listOf(
            Payment("1", "o", "FJ-00001", 2000, "Tunai", "2026-12-25T04:00:00Z"),
            Payment("2", "o", "FJ-00002", 50000, "Tunai", "2026-11-10T04:00:00Z")
        )
        assertEquals(2000, revenueLast7Days(payments, LocalDate.of(2026, 12, 25)))
        val months = revenuePerMonth(payments)
        assertEquals("2026-12" to 2000, months[0])
        assertEquals("Desember 2026", monthLabel("2026-12"))
    }

    @Test fun imageSniffAndCancelMode() {
        assertEquals("jpg", sniffImageExt(byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0)))
        assertEquals("png", sniffImageExt(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0, 0, 0, 0)))
        assertNull(sniffImageExt("bukan gambar".toByteArray()))
        assertEquals("direct", customerCancelMode("PENDING"))
        assertEquals("request", customerCancelMode("IN_PROGRESS"))
        assertEquals("forbidden", customerCancelMode("COMPLETED"))
    }

    @Test fun tokenHashShape() {
        val h = sha256Hex("token-rahasia")
        assertEquals(64, h.length)
        assertTrue(Regex("^[0-9a-f]{64}$").matches(h))
        assertEquals(48, randomToken().length)
    }
}
