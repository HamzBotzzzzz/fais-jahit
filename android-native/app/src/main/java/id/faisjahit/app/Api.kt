package id.faisjahit.app

import android.content.Context
import android.content.SharedPreferences
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Executors

class ApiException(message: String) : Exception(message)

/** Klien Supabase REST/Auth/Storage via HttpURLConnection. Semua panggilan blocking — panggil dari background. */
class Api(context: Context) {
    private val base = BuildConfig.SUPABASE_URL.trimEnd('/')
    private val publishableKey = BuildConfig.SUPABASE_PUBLISHABLE_KEY
    private val prefs: SharedPreferences =
        context.getSharedPreferences("fais_jahit_session", Context.MODE_PRIVATE)

    var accessToken: String?
        get() = prefs.getString("access_token", null)
        private set(v) { prefs.edit().putString("access_token", v).apply() }
    private var refreshToken: String?
        get() = prefs.getString("refresh_token", null)
        set(v) { prefs.edit().putString("refresh_token", v).apply() }
    var adminEmail: String?
        get() = prefs.getString("admin_email", null)
        private set(v) { prefs.edit().putString("admin_email", v).apply() }
    private var userId: String?
        get() = prefs.getString("user_id", null)
        set(v) { prefs.edit().putString("user_id", v).apply() }

    val hasSession: Boolean get() = !accessToken.isNullOrBlank()

    fun clearSession() {
        prefs.edit().remove("access_token").remove("refresh_token")
            .remove("user_id").remove("admin_email").apply()
    }

    // ------------------------------------------------------------ HTTP dasar --
    private fun request(
        method: String, path: String, body: ByteArray? = null,
        contentType: String = "application/json", bearer: String? = null,
        extraHeaders: Map<String, String> = emptyMap()
    ): Pair<Int, ByteArray> {
        val conn = URL(base + path).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = method
            conn.connectTimeout = 15000
            conn.readTimeout = 30000
            conn.setRequestProperty("apikey", publishableKey)
            conn.setRequestProperty("Authorization", "Bearer " + (bearer ?: publishableKey))
            conn.setRequestProperty("Accept", "application/json")
            for ((k, v) in extraHeaders) conn.setRequestProperty(k, v)
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", contentType)
                conn.outputStream.use { it.write(body) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val bytes = stream?.readBytes() ?: ByteArray(0)
            return code to bytes
        } catch (e: IOException) {
            throw ApiException("Tidak bisa terhubung ke server. Periksa koneksi internet, lalu coba lagi.")
        } finally {
            conn.disconnect()
        }
    }

    private fun errorMessage(code: Int, bytes: ByteArray): String {
        val text = String(bytes, Charsets.UTF_8)
        val msg = try {
            val m = Json.parse(text).asMap()
            m.str("message").ifEmpty { m.str("msg") }.ifEmpty { m.str("error_description") }
                .ifEmpty { m.str("error") }
        } catch (e: Exception) { "" }
        return when {
            msg.isNotBlank() -> msg
            code == 401 || code == 403 -> "Sesi berakhir atau akses ditolak. Silakan login ulang."
            code >= 500 -> "Server sedang bermasalah (kode $code). Coba lagi sebentar."
            else -> "Permintaan gagal (kode $code). Coba lagi."
        }
    }

    private fun jsonRequest(
        method: String, path: String, body: Any? = null, bearer: String? = null,
        extraHeaders: Map<String, String> = emptyMap()
    ): Any? {
        val bytes = body?.let { Json.stringify(it).toByteArray(Charsets.UTF_8) }
        val (code, resp) = request(method, path, bytes, bearer = bearer, extraHeaders = extraHeaders)
        if (code !in 200..299) throw ApiException(errorMessage(code, resp))
        val text = String(resp, Charsets.UTF_8).trim()
        if (text.isEmpty()) return null
        return try { Json.parse(text) } catch (e: Exception) { null }
    }

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

    // ------------------------------------------------------------- publik --
    fun listServices(): List<ServiceItem> =
        jsonRequest("GET", "/rest/v1/services?select=*&order=sort_order.asc").asList().map {
            val m = it.asMap()
            ServiceItem(m.str("id"), m.str("name"), m.str("description"),
                m.intOrNull("price_from"), m.bool("active"), m.intOrNull("sort_order") ?: 0)
        }

    fun listPortfolio(): List<PortfolioItem> =
        jsonRequest("GET", "/rest/v1/portfolio?select=*&order=sort_order.asc").asList().map {
            val m = it.asMap()
            PortfolioItem(m.str("id"), m.str("title"), m.str("description"),
                m.strOrNull("image_url"), m.bool("is_illustration"), m.bool("active"))
        }

    fun uploadOrderImage(idempotencyKey: String, bytes: ByteArray, ext: String): String {
        val path = "$idempotencyKey/${newUuid()}.$ext"
        val (code, resp) = request(
            "POST", "/storage/v1/object/order-images/$path", bytes,
            contentType = mimeForExt(ext),
            extraHeaders = mapOf("x-upsert" to "false")
        )
        if (code !in 200..299)
            throw ApiException("Gagal mengunggah foto: " + errorMessage(code, resp))
        return path
    }

    fun submitOrder(payload: Map<String, Any?>): Order =
        parseOrder(jsonRequest("POST", "/rest/v1/rpc/submit_order", mapOf("p" to payload)))

    fun trackOrder(orderNumber: String, token: String): Order? {
        val data = jsonRequest("POST", "/rest/v1/rpc/track_order", mapOf(
            "p_order_number" to orderNumber.trim().uppercase(),
            "p_token_hash" to sha256Hex(token.trim())
        )) ?: return null
        return parseOrder(data)
    }

    fun customerRespondPrice(orderNumber: String, token: String, approve: Boolean): Order =
        parseOrder(jsonRequest("POST", "/rest/v1/rpc/customer_respond_price", mapOf(
            "p_order_number" to orderNumber.trim().uppercase(),
            "p_token_hash" to sha256Hex(token.trim()),
            "p_approve" to approve
        )))

    fun customerRequestCancel(orderNumber: String, token: String, reason: String): Order =
        parseOrder(jsonRequest("POST", "/rest/v1/rpc/customer_request_cancel", mapOf(
            "p_order_number" to orderNumber.trim().uppercase(),
            "p_token_hash" to sha256Hex(token.trim()),
            "p_reason" to reason
        )))

    // ---------------------------------------------------------------- auth --
    fun signIn(email: String, password: String) {
        val data = try {
            jsonRequest("POST", "/auth/v1/token?grant_type=password",
                mapOf("email" to email.trim(), "password" to password)).asMap()
        } catch (e: ApiException) {
            throw ApiException("Login gagal. Periksa email dan password admin, lalu coba lagi.")
        }
        saveSession(data, email.trim())
        if (!isAdmin()) {
            clearSession()
            throw ApiException("Akun ini belum diberi role admin. Hubungi pemilik bisnis untuk memberi role admin di Supabase.")
        }
    }

    private fun saveSession(data: Map<String, Any?>, email: String? = null) {
        accessToken = data.strOrNull("access_token")
        refreshToken = data.strOrNull("refresh_token")
        userId = data["user"].asMap().strOrNull("id") ?: userId
        if (email != null) adminEmail = email
    }

    /** Refresh sesi bila perlu. Return true bila sesi admin masih sah. */
    fun ensureAdminSession(): Boolean {
        if (!hasSession) return false
        if (isAdmin()) return true
        val rt = refreshToken ?: return false
        return try {
            val data = jsonRequest("POST", "/auth/v1/token?grant_type=refresh_token",
                mapOf("refresh_token" to rt)).asMap()
            saveSession(data)
            isAdmin()
        } catch (e: Exception) {
            clearSession(); false
        }
    }

    private fun isAdmin(): Boolean {
        val uid = userId ?: return false
        val token = accessToken ?: return false
        return try {
            val rows = jsonRequest(
                "GET", "/rest/v1/profiles?select=role&id=eq.${enc(uid)}", bearer = token
            ).asList()
            rows.firstOrNull().asMap().str("role") == "admin"
        } catch (e: Exception) { false }
    }

    fun signOut() {
        val token = accessToken
        clearSession()
        if (token != null) try {
            request("POST", "/auth/v1/logout", ByteArray(0), bearer = token)
        } catch (e: Exception) { /* sesi lokal sudah dibersihkan */ }
    }

    private fun adminJson(method: String, path: String, body: Any? = null,
                          extraHeaders: Map<String, String> = emptyMap()): Any? {
        val token = accessToken ?: throw ApiException("Sesi admin berakhir. Silakan login ulang.")
        return try {
            jsonRequest(method, path, body, bearer = token, extraHeaders = extraHeaders)
        } catch (e: ApiException) {
            // Token kedaluwarsa di tengah jalan: refresh sekali lalu ulangi.
            if (ensureAdminSession() && accessToken != token) {
                jsonRequest(method, path, body, bearer = accessToken, extraHeaders = extraHeaders)
            } else throw e
        }
    }

    // --------------------------------------------------------------- admin --
    fun adminListOrders(): List<Order> {
        val select = "*,customers(full_name,whatsapp),order_items(*),order_images(*),order_status_history(*)"
        return adminJson("GET",
            "/rest/v1/orders?select=${enc(select)}&order=created_at.desc")
            .asList().map { parseOrder(it) }
    }

    fun adminTransition(orderId: String, to: String, reason: String = "",
                        price: Int? = null, pickupFee: Int? = null,
                        estimated: String? = null, adminNote: String? = null): Order =
        parseOrder(adminJson("POST", "/rest/v1/rpc/admin_transition_order", mapOf(
            "p_order_id" to orderId, "p_to" to to, "p_reason" to reason,
            "p_price" to price, "p_pickup_fee" to pickupFee,
            "p_estimated_completion" to estimated, "p_admin_note" to adminNote
        )))

    fun adminUpdateOrder(orderId: String, price: Int? = null, pickupFee: Int? = null,
                         estimated: String? = null, adminNote: String? = null,
                         paid: Boolean? = null): Order =
        parseOrder(adminJson("POST", "/rest/v1/rpc/admin_update_order", mapOf(
            "p_order_id" to orderId, "p_price" to price, "p_pickup_fee" to pickupFee,
            "p_estimated_completion" to estimated, "p_admin_note" to adminNote, "p_paid" to paid
        )))

    fun adminDismissCancel(orderId: String): Order =
        parseOrder(adminJson("POST", "/rest/v1/rpc/admin_dismiss_cancel",
            mapOf("p_order_id" to orderId)))

    fun adminSignedImageUrl(path: String): String? {
        return try {
            val data = adminJson("POST", "/storage/v1/object/sign/order-images/$path",
                mapOf("expiresIn" to 3600)).asMap()
            val signed = data.str("signedURL").ifEmpty { data.str("signedUrl") }
            if (signed.isBlank()) null
            else if (signed.startsWith("http")) signed
            else base + "/storage/v1" + signed
        } catch (e: Exception) { null }
    }

    fun downloadBytes(url: String): ByteArray? = try {
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.connectTimeout = 15000; conn.readTimeout = 30000
        if (conn.responseCode in 200..299) conn.inputStream.readBytes() else null
    } catch (e: Exception) { null }

    fun adminListPayments(): List<Payment> =
        adminJson("GET", "/rest/v1/payments?select=*,orders(order_number)&order=created_at.desc")
            .asList().map {
                val m = it.asMap()
                Payment(m.str("id"), m.str("order_id"),
                    m["orders"].asMap().str("order_number"),
                    m.intOrNull("amount") ?: 0, m.str("method"), m.str("created_at"))
            }

    fun adminRecordPayment(orderId: String, amount: Int, method: String) {
        adminJson("POST", "/rest/v1/payments",
            mapOf("order_id" to orderId, "amount" to amount, "method" to method.ifBlank { "Tunai" }),
            extraHeaders = mapOf("Prefer" to "return=minimal"))
        adminJson("PATCH", "/rest/v1/orders?id=eq.${enc(orderId)}",
            mapOf("paid" to true), extraHeaders = mapOf("Prefer" to "return=minimal"))
    }

    fun adminUpdateService(id: String, active: Boolean? = null, priceFrom: Int? = null,
                           clearPrice: Boolean = false) {
        val body = LinkedHashMap<String, Any?>()
        if (active != null) body["active"] = active
        if (clearPrice) body["price_from"] = null else if (priceFrom != null) body["price_from"] = priceFrom
        adminJson("PATCH", "/rest/v1/services?id=eq.${enc(id)}", body,
            extraHeaders = mapOf("Prefer" to "return=minimal"))
    }

    fun adminUpdatePortfolioActive(id: String, active: Boolean) {
        adminJson("PATCH", "/rest/v1/portfolio?id=eq.${enc(id)}",
            mapOf("active" to active), extraHeaders = mapOf("Prefer" to "return=minimal"))
    }

    fun getSettings(): Map<String, Any?> =
        jsonRequest("GET", "/rest/v1/business_settings?select=*&id=eq.1")
            .asList().firstOrNull().asMap()

    fun adminSaveSettings(fields: Map<String, Any?>) {
        val body = LinkedHashMap(fields); body["id"] = 1
        adminJson("POST", "/rest/v1/business_settings", body,
            extraHeaders = mapOf("Prefer" to "resolution=merge-duplicates,return=minimal"))
    }
}

/** Jalankan kerja background, hasil di main thread. */
object Async {
    private val pool = Executors.newFixedThreadPool(3)
    private val main = android.os.Handler(android.os.Looper.getMainLooper())
    fun <T> run(work: () -> T, onOk: (T) -> Unit, onErr: (String) -> Unit) {
        pool.execute {
            try {
                val r = work()
                main.post { onOk(r) }
            } catch (e: ApiException) {
                main.post { onErr(e.message ?: "Terjadi kesalahan.") }
            } catch (e: Exception) {
                main.post { onErr("Terjadi kesalahan: ${e.message ?: e.javaClass.simpleName}") }
            }
        }
    }
}
