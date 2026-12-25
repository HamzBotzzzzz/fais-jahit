package id.faisjahit.app

import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.UUID

object Business {
    const val NAME = "FAIS JAHIT"
    const val TAGLINE = "Jahitan yang lebih pas."
    const val WHATSAPP = "6288214989352"
    const val ADDRESS = "7GW6+PC7 Weru Lor, Kabupaten Cirebon, Jawa Barat, Indonesia"
    const val MAPS_URL =
        "https://www.google.com/maps/search/?api=1&query=7GW6%2BPC7%2BWeru%2BLor%2BKabupaten%2BCirebon"
    const val LIMITATION =
        "FAIS JAHIT melayani permak dan perbaikan pakaian, bukan pembuatan baju atau celana baru."
}

val CLOTHING_TYPES = listOf("Baju", "Celana", "Rok", "Jaket", "Lainnya")
val ALTERATION_TYPES = listOf(
    "Potong panjang/pendek", "Permak ukuran", "Ganti kancing",
    "Ganti resleting", "Perbaikan jahitan", "Lainnya"
)

data class ServiceItem(
    val id: String, val name: String, val description: String,
    val priceFrom: Int?, val active: Boolean, val sortOrder: Int
)

data class PortfolioItem(
    val id: String, val title: String, val description: String,
    val imageUrl: String?, val isIllustration: Boolean, val active: Boolean
)

data class HistoryEntry(
    val fromStatus: String?, val toStatus: String, val note: String,
    val actor: String, val createdAt: String
)

data class OrderImage(val id: String, val name: String, val path: String?)

data class Order(
    val id: String,
    val orderNumber: String,
    val customerName: String,
    val whatsapp: String,
    val clothingType: String,
    val alterationType: String,
    val quantity: Int,
    val description: String,
    val pickupMethod: String, // jemput | antar
    val pickupAddress: String,
    val pickupVillage: String,
    val pickupNotes: String,
    val mapsLink: String,
    val status: String,
    val price: Int?,
    val pickupFee: Int?,
    val estimatedCompletion: String?,
    val priceApproved: Boolean?,
    val cancellationRequested: Boolean,
    val rejectionReason: String,
    val cancelReason: String,
    val adminNoteVisible: String,
    val paid: Boolean,
    val images: List<OrderImage>,
    val history: List<HistoryEntry>,
    val createdAt: String,
    val duplicate: Boolean = false
) {
    val total: Int? get() = if (price == null) null else price + (pickupFee ?: 0)
}

data class Payment(
    val id: String, val orderId: String, val orderNumber: String,
    val amount: Int, val method: String, val createdAt: String
)

fun parseOrder(raw: Any?): Order {
    val r = raw.asMap()
    val cust = r["customers"].asMap()
    val item = r["order_items"].asList().firstOrNull().asMap()
    val images = r["order_images"].asList().map {
        val m = it.asMap()
        OrderImage(m.str("id"), m.str("file_name"), m.strOrNull("storage_path"))
    }
    val history = r["order_status_history"].asList().map {
        val m = it.asMap()
        HistoryEntry(
            m.strOrNull("from_status"), m.str("to_status"), m.str("note"),
            m.str("actor").ifEmpty { "system" }, m.str("created_at")
        )
    }.sortedBy { it.createdAt }
    return Order(
        id = r.str("id"),
        orderNumber = r.str("order_number"),
        customerName = cust.str("full_name").ifEmpty { r.str("customer_name") },
        whatsapp = cust.str("whatsapp").ifEmpty { r.str("whatsapp") },
        clothingType = item.str("clothing_type").ifEmpty { r.str("clothing_type") },
        alterationType = item.str("alteration_type").ifEmpty { r.str("alteration_type") },
        quantity = item.intOrNull("quantity") ?: r.intOrNull("quantity") ?: 1,
        description = item.str("description").ifEmpty { r.str("description") },
        pickupMethod = r.str("pickup_method").ifEmpty { "antar" },
        pickupAddress = r.str("pickup_address"),
        pickupVillage = r.str("pickup_village"),
        pickupNotes = r.str("pickup_notes"),
        mapsLink = r.str("maps_link"),
        status = r.str("status"),
        price = r.intOrNull("price"),
        pickupFee = r.intOrNull("pickup_fee"),
        estimatedCompletion = r.strOrNull("estimated_completion"),
        priceApproved = r.boolOrNull("price_approved"),
        cancellationRequested = r.bool("cancellation_requested"),
        rejectionReason = r.str("rejection_reason"),
        cancelReason = r.str("cancel_reason"),
        adminNoteVisible = r.str("admin_note_visible"),
        paid = r.bool("paid"),
        images = images,
        history = history,
        createdAt = r.str("created_at"),
        duplicate = r.bool("duplicate")
    )
}

// ------------------------------------------------------------------ status --
val STATUS_LABELS = mapOf(
    "PENDING" to "Menunggu konfirmasi admin",
    "ACCEPTED" to "Diterima — menunggu persetujuan harga",
    "REJECTED" to "Ditolak",
    "WAITING_FOR_PICKUP" to "Menunggu penjemputan",
    "WAITING_FOR_DROPOFF" to "Menunggu diantar ke workshop",
    "ITEM_RECEIVED" to "Pakaian diterima",
    "IN_PROGRESS" to "Sedang dikerjakan",
    "READY" to "Selesai — siap diambil/dikirim",
    "SHIPPING" to "Dalam pengiriman",
    "COMPLETED" to "Selesai",
    "CANCELLED" to "Dibatalkan"
)
val STATUS_SHORT = mapOf(
    "PENDING" to "Menunggu", "ACCEPTED" to "Diterima", "REJECTED" to "Ditolak",
    "WAITING_FOR_PICKUP" to "Dijemput", "WAITING_FOR_DROPOFF" to "Diantar",
    "ITEM_RECEIVED" to "Pakaian diterima", "IN_PROGRESS" to "Dikerjakan",
    "READY" to "Siap", "SHIPPING" to "Dikirim", "COMPLETED" to "Selesai",
    "CANCELLED" to "Dibatalkan"
)

fun isTerminal(status: String) = status in setOf("REJECTED", "COMPLETED", "CANCELLED")

/** Satu tahap pada stepper timeline. */
data class Step(val key: String, val label: String, val state: Int) // 0=belum,1=sekarang,2=selesai

/**
 * Stepper yang jelas: Menunggu → Diterima → (Dijemput/Diantar) → Pakaian diterima
 * → Dikerjakan → Siap → Dikirim → Selesai. Untuk metode antar, tahap kirim tetap
 * ditampilkan (customer bisa ambil sendiri: READY langsung COMPLETED).
 */
fun stepperFor(order: Order): List<Step> {
    if (order.status == "REJECTED")
        return listOf(Step("PENDING", "Menunggu konfirmasi", 2), Step("REJECTED", "Ditolak admin", 1))
    if (order.status == "CANCELLED")
        return listOf(Step("CANCELLED", "Order dibatalkan", 1))
    val handover = if (order.pickupMethod == "jemput")
        "WAITING_FOR_PICKUP" to "Pakaian dijemput"
    else
        "WAITING_FOR_DROPOFF" to "Pakaian diantar ke workshop"
    val stages = listOf(
        "PENDING" to "Menunggu konfirmasi admin",
        "ACCEPTED" to "Diterima — setujui harga",
        handover,
        "ITEM_RECEIVED" to "Pakaian diterima workshop",
        "IN_PROGRESS" to "Sedang dikerjakan",
        "READY" to "Siap diambil / dikirim",
        "SHIPPING" to "Dalam pengiriman",
        "COMPLETED" to "Selesai"
    )
    val idx = stages.indexOfFirst { it.first == order.status }.coerceAtLeast(0)
    return stages.mapIndexed { i, (key, label) ->
        Step(key, label, when {
            order.status == "COMPLETED" -> 2
            i < idx -> 2
            i == idx -> 1
            else -> 0
        })
    }
}

/** Penjelasan "sekarang order ada di mana, siapa menunggu apa" — anti bingung. */
fun statusExplanation(order: Order): String = when (order.status) {
    "PENDING" -> "Order baru masuk. Admin perlu menentukan harga, ongkos, dan estimasi, lalu menerima order ini."
    "ACCEPTED" -> if (order.priceApproved == true)
        "Harga sudah disetujui customer. Berikutnya pakaian perlu sampai ke workshop" +
            if (order.pickupMethod == "jemput") " — jadwalkan penjemputan." else " — customer mengantar sendiri."
    else
        "Harga sudah ditentukan. Sekarang MENUNGGU CUSTOMER menyetujui harga ${formatIDR(order.total)} di halaman Lacak. Pakaian belum boleh dikerjakan sebelum disetujui."
    "WAITING_FOR_PICKUP" -> if (waitingPriceApproval(order))
        "Harga ${formatIDR(order.total)} BELUM disetujui customer. Order belum bisa lanjut. Minta customer menyetujui harga dulu di menu Lacak, atau kembalikan order ke tahap Diterima."
    else "Harga sudah disetujui. Menunggu pakaian dijemput dari rumah customer. Setelah pakaian di tangan workshop, tandai pakaian diterima."
    "WAITING_FOR_DROPOFF" -> if (waitingPriceApproval(order))
        "Harga ${formatIDR(order.total)} BELUM disetujui customer. Order belum bisa lanjut. Minta customer menyetujui harga dulu di menu Lacak, atau kembalikan order ke tahap Diterima."
    else "Harga sudah disetujui. Menunggu customer mengantar pakaian ke workshop. Setelah pakaian sampai, tandai pakaian diterima."
    "ITEM_RECEIVED" -> "Pakaian sudah di workshop dan harga sudah disetujui. Berikutnya mulai kerjakan."
    "IN_PROGRESS" -> "Pakaian sedang dikerjakan. Kalau sudah jadi, tandai siap."
    "READY" -> "Pekerjaan selesai. Kirim ke customer, atau selesaikan langsung kalau customer ambil sendiri."
    "SHIPPING" -> "Pakaian dalam perjalanan ke customer. Selesaikan order setelah diterima customer."
    "COMPLETED" -> "Order selesai. Tidak ada tindakan lanjutan."
    "REJECTED" -> "Order ditolak admin." + if (order.rejectionReason.isNotBlank()) " Alasan: ${order.rejectionReason}" else ""
    "CANCELLED" -> "Order dibatalkan." + if (order.cancelReason.isNotBlank()) " Alasan: ${order.cancelReason}" else ""
    else -> STATUS_LABELS[order.status] ?: order.status
}

/**
 * Harga sudah ditentukan admin, tapi customer BELUM memutuskan (belum setuju,
 * belum menolak). Selama keadaan ini, order TIDAK BOLEH lanjut ke tahap mana
 * pun — admin menunggu customer. Ini gerbang anti-deadlock.
 */
fun waitingPriceApproval(order: Order): Boolean =
    order.price != null && order.priceApproved == null &&
        order.status in setOf("ACCEPTED", "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF")

/** Customer masih boleh menyetujui/menolak harga (termasuk order yang terlanjur lanjut). */
fun customerCanRespondPrice(order: Order): Boolean = waitingPriceApproval(order)

/** Aksi utama admin berikutnya (satu tombol besar). null = tidak ada / sedang menunggu customer. */
data class NextAction(val toStatus: String, val label: String, val needsPriceForm: Boolean = false)

fun nextAdminAction(order: Order): NextAction? = when (order.status) {
    "PENDING" -> NextAction("ACCEPTED", "Terima & tentukan harga", needsPriceForm = true)
    // GERBANG HARGA: sebelum customer menyetujui, TIDAK ADA tombol lanjut.
    "ACCEPTED" -> if (order.priceApproved != true) null
    else if (order.pickupMethod == "jemput")
        NextAction("WAITING_FOR_PICKUP", "Jadwalkan penjemputan pakaian")
    else
        NextAction("WAITING_FOR_DROPOFF", "Minta customer antar pakaian")
    "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF" ->
        if (order.priceApproved != true) null
        else NextAction("ITEM_RECEIVED", "Tandai pakaian sudah diterima")
    "ITEM_RECEIVED" -> if (order.priceApproved != true) null else NextAction("IN_PROGRESS", "Mulai kerjakan")
    "IN_PROGRESS" -> NextAction("READY", "Tandai pekerjaan siap")
    "READY" -> NextAction("SHIPPING", "Kirim ke customer")
    "SHIPPING" -> NextAction("COMPLETED", "Selesaikan order")
    else -> null
}

fun customerCancelMode(status: String): String = when (status) {
    "PENDING" -> "direct"
    "ACCEPTED", "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF", "ITEM_RECEIVED", "IN_PROGRESS" -> "request"
    else -> "forbidden"
}

// ---------------------------------------------------------------- validasi --
fun normalizeWhatsapp(raw: String): String? {
    var n = raw.filter { it.isDigit() || it == '+' }.removePrefix("+")
    n = when {
        n.startsWith("0") -> "62" + n.drop(1)
        n.startsWith("8") -> "62" + n
        else -> n
    }
    return if (Regex("^628\\d{7,12}$").matches(n)) n else null
}

const val PICKUP_FEE_MIN = 1000
const val PICKUP_FEE_MAX = 3000

/** Error per-field untuk form terima order. Key: price/pickupFee/estimated. */
fun validateAcceptanceFields(
    pickupMethod: String, price: Int?, pickupFee: Int?, estimated: String?
): Map<String, String> {
    val e = LinkedHashMap<String, String>()
    if (price == null || price <= 0) e["price"] = "Harga final wajib diisi dan lebih dari Rp0."
    if (pickupMethod == "jemput") {
        if (pickupFee == null) e["pickupFee"] = "Ongkos jemput wajib ditentukan."
        else if (pickupFee < PICKUP_FEE_MIN || pickupFee > PICKUP_FEE_MAX)
            e["pickupFee"] = "Ongkos jemput harus antara Rp1.000–Rp3.000 (sesuai jarak rumah customer)."
    } else {
        if (pickupFee != null && pickupFee != 0)
            e["pickupFee"] = "Antar sendiri ke workshop: ongkos jemput harus Rp0."
    }
    if (estimated.isNullOrBlank()) e["estimated"] = "Estimasi tanggal selesai wajib dipilih."
    return e
}

const val MAX_IMAGES = 5
const val MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** "jpg" | "png" | "webp" dari magic bytes, null bila bukan gambar yang didukung. */
fun sniffImageExt(b: ByteArray): String? {
    if (b.size >= 3 && b[0] == 0xFF.toByte() && b[1] == 0xD8.toByte() && b[2] == 0xFF.toByte()) return "jpg"
    if (b.size >= 8 && b[0] == 0x89.toByte() && b[1] == 0x50.toByte() &&
        b[2] == 0x4E.toByte() && b[3] == 0x47.toByte()) return "png"
    if (b.size >= 12 && String(b, 0, 4, Charsets.US_ASCII) == "RIFF" &&
        String(b, 8, 4, Charsets.US_ASCII) == "WEBP") return "webp"
    return null
}

fun mimeForExt(ext: String) = when (ext) {
    "jpg" -> "image/jpeg"; "png" -> "image/png"; else -> "image/webp"
}

// ------------------------------------------------------------------ format --
fun formatIDR(n: Int?): String {
    if (n == null) return "Belum ditentukan admin"
    val s = n.toString(); val sb = StringBuilder("Rp")
    for ((i, c) in s.withIndex()) {
        if (i > 0 && (s.length - i) % 3 == 0) sb.append('.')
        sb.append(c)
    }
    return sb.toString()
}

val JAKARTA: ZoneId = ZoneId.of("Asia/Jakarta")
private val ID_LOCALE = Locale("id", "ID")

fun formatDateTimeJakarta(iso: String): String = try {
    val f = DateTimeFormatter.ofPattern("d MMMM yyyy 'pukul' HH.mm 'WIB'", ID_LOCALE)
    Instant.parse(iso).atZone(JAKARTA).format(f)
} catch (e: Exception) { iso }

fun formatDateJakarta(isoDate: String?): String {
    if (isoDate.isNullOrBlank()) return "Belum ditentukan admin"
    return try {
        val d = LocalDate.parse(isoDate.take(10))
        d.format(DateTimeFormatter.ofPattern("d MMMM yyyy", ID_LOCALE))
    } catch (e: Exception) { isoDate }
}

fun waLink(number: String, message: String): String =
    "https://wa.me/$number?text=" + java.net.URLEncoder.encode(message, "UTF-8").replace("+", "%20")

fun sha256Hex(text: String): String =
    MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8))
        .joinToString("") { "%02x".format(it) }

fun randomToken(): String {
    val b = ByteArray(24); SecureRandom().nextBytes(b)
    return b.joinToString("") { "%02x".format(it) }
}

fun newUuid(): String = UUID.randomUUID().toString()

// ------------------------------------------------------------------- chart --
data class DayCount(val date: LocalDate, val label: String, val count: Int, val isToday: Boolean)

/** Order masuk 7 hari terakhir (batas hari Asia/Jakarta), hari kosong tetap 0. */
fun ordersLast7Days(orders: List<Order>, today: LocalDate = LocalDate.now(JAKARTA)): List<DayCount> {
    val fmt = DateTimeFormatter.ofPattern("EEE", ID_LOCALE)
    return (6 downTo 0).map { back ->
        val day = today.minusDays(back.toLong())
        val count = orders.count { o ->
            try { Instant.parse(o.createdAt).atZone(JAKARTA).toLocalDate() == day }
            catch (e: Exception) { false }
        }
        DayCount(day, day.format(fmt).replaceFirstChar { it.uppercase() }, count, back == 0)
    }
}

fun revenueLast7Days(payments: List<Payment>, today: LocalDate = LocalDate.now(JAKARTA)): Int {
    val from = today.minusDays(6)
    return payments.filter { p ->
        try {
            val d = Instant.parse(p.createdAt).atZone(JAKARTA).toLocalDate()
            !d.isBefore(from) && !d.isAfter(today)
        } catch (e: Exception) { false }
    }.sumOf { it.amount }
}

val STATUS_GROUPS = listOf(
    "Menunggu" to setOf("PENDING"),
    "Diterima" to setOf("ACCEPTED", "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF"),
    "Dikerjakan" to setOf("ITEM_RECEIVED", "IN_PROGRESS"),
    "Siap / Dikirim" to setOf("READY", "SHIPPING"),
    "Selesai" to setOf("COMPLETED"),
    "Ditolak / Batal" to setOf("REJECTED", "CANCELLED")
)

fun ordersPerStatusGroup(orders: List<Order>): List<Pair<String, Int>> =
    STATUS_GROUPS.map { (label, set) -> label to orders.count { it.status in set } }

/** Pendapatan per bulan (yyyy-MM Jakarta) urut terbaru dulu. */
fun revenuePerMonth(payments: List<Payment>): List<Pair<String, Int>> {
    val map = sortedMapOf<String, Int>(reverseOrder())
    for (p in payments) {
        try {
            val d = Instant.parse(p.createdAt).atZone(JAKARTA).toLocalDate()
            val key = "%04d-%02d".format(d.year, d.monthValue)
            map[key] = (map[key] ?: 0) + p.amount
        } catch (e: Exception) { /* abaikan tanggal rusak */ }
    }
    return map.entries.map { it.key to it.value }
}

fun monthLabel(yyyyMm: String): String = try {
    val d = LocalDate.parse("$yyyyMm-01")
    d.format(DateTimeFormatter.ofPattern("MMMM yyyy", ID_LOCALE))
} catch (e: Exception) { yyyyMm }
