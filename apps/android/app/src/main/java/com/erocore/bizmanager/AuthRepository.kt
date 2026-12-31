package com.erocore.bizmanager

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

data class BusinessWorkspace(
    val id: String,
    val name: String,
    val category: String,
    val currencyCode: String,
    val role: String
)

data class AuthResult(val message: String, val needsConfirmation: Boolean = false)


data class InventoryProduct(
    val id: String, val name: String, val sku: String, val unit: String,
    val purchasePrice: Double, val sellingPrice: Double, val stock: Double,
    val threshold: Double, val active: Boolean
)

data class DashboardSnapshot(
    val todaySales: Double, val todayCount: Int, val monthSales: Double, val monthCount: Int,
    val todayExpenses: Double, val monthExpenses: Double, val debts: Double,
    val productCount: Int, val lowStock: List<Pair<String, Double>>, val recent: List<Triple<String, Double, String>>
)



data class SaleCustomer(val id: String, val name: String, val phone: String)
data class SaleReceipt(val receiptNumber: String, val subtotal: Double, val discount: Double, val total: Double, val amountPaid: Double, val balance: Double)

class AuthRepository(context: Context) {
    private val baseUrl = BuildConfig.SUPABASE_URL
    private val apiKey = BuildConfig.SUPABASE_PUBLISHABLE_KEY
    private val http = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()
    private val prefs = EncryptedSharedPreferences.create(
        context,
        "bizmanager_secure_session",
        MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )

    suspend fun signIn(email: String, password: String): AuthResult = withContext(Dispatchers.IO) {
        val json = JSONObject().put("email", email.trim()).put("password", password)
        val result = request("/auth/v1/token?grant_type=password", json)
        saveSession(result)
        AuthResult("Signed in successfully.")
    }

    suspend fun signUp(email: String, password: String): AuthResult = withContext(Dispatchers.IO) {
        val json = JSONObject().put("email", email.trim()).put("password", password)
        val result = request("/auth/v1/signup", json)
        if (result.has("access_token")) {
            saveSession(result)
            AuthResult("Account created successfully.")
        } else {
            AuthResult("Account created. Check your email to confirm your address, then sign in.", true)
        }
    }

    suspend fun sendPasswordReset(email: String) = withContext(Dispatchers.IO) {
        if (!email.contains("@")) throw IOException("Enter a valid email address.")
        val body = JSONObject()
            .put("email", email.trim())
            .put("redirect_to", "https://bizmanager-two.vercel.app/reset-password")
        request("/auth/v1/recover", body)
    }

    suspend fun restoreSession(): Boolean = withContext(Dispatchers.IO) {
        val refreshToken = prefs.getString("refresh_token", null) ?: return@withContext false
        try {
            val result = request(
                "/auth/v1/token?grant_type=refresh_token",
                JSONObject().put("refresh_token", refreshToken)
            )
            saveSession(result)
            true
        } catch (_: Exception) {
            false
        }
    }

    suspend fun loadWorkspace(): BusinessWorkspace? = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: return@withContext null
        val userId = prefs.getString("user_id", null) ?: return@withContext null
        val membershipText = get("/rest/v1/business_members?select=business_id,role&user_id=eq.$userId&limit=1", token)
        val memberships = JSONArray(membershipText)
        if (memberships.length() == 0) return@withContext null
        val membership = memberships.getJSONObject(0)
        val businessId = membership.getString("business_id")
        val businessText = get(
            "/rest/v1/businesses?select=id,name,category,currency_code&id=eq.$businessId&limit=1",
            token
        )
        val businesses = JSONArray(businessText)
        if (businesses.length() == 0) return@withContext null
        val business = businesses.getJSONObject(0)
        BusinessWorkspace(
            id = business.getString("id"),
            name = business.optString("name", "My business"),
            category = business.optString("category", "general"),
            currencyCode = business.optString("currency_code", "NGN"),
            role = membership.optString("role", "staff")
        )
    }


    suspend fun loadDashboard(workspace: BusinessWorkspace): DashboardSnapshot = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        val zone = java.time.ZoneId.of("Africa/Lagos")
        val today = java.time.LocalDate.now(zone)
        val month = today.withDayOfMonth(1)
        val start = month.atStartOfDay(zone).toInstant().toString()
        val dayStart = today.atStartOfDay(zone).toInstant().toString()
        val nextDay = today.plusDays(1).atStartOfDay(zone).toInstant().toString()
        val id = workspace.id
        fun rows(path: String) = JSONArray(get("/rest/v1/" + path, token))
        fun total(a: JSONArray, key: String) = (0 until a.length()).sumOf { a.optJSONObject(it)?.optDouble(key, 0.0) ?: 0.0 }
        val monthSales = rows("sales?select=total&business_id=eq.$id&status=eq.completed&sold_at=gte.$start")
        val daySales = rows("sales?select=total&business_id=eq.$id&status=eq.completed&sold_at=gte.$dayStart&sold_at=lt.$nextDay")
        val expensesAllowed = workspace.role == "owner" || workspace.role == "manager"
        val monthExpenses = if (expensesAllowed) rows("expenses?select=amount&business_id=eq.$id&expense_date=gte.$month") else JSONArray()
        val dayExpenses = if (expensesAllowed) rows("expenses?select=amount&business_id=eq.$id&expense_date=eq.$today") else JSONArray()
        val debts = rows("customer_debts?select=balance&business_id=eq.$id&status=in.(open,partially_paid)")
        val products = rows("products?select=name,stock_quantity,low_stock_threshold&business_id=eq.$id&is_active=eq.true")
        val low = (0 until products.length()).mapNotNull { i ->
            val p = products.optJSONObject(i) ?: return@mapNotNull null
            val q = p.optDouble("stock_quantity", 0.0)
            if (q <= p.optDouble("low_stock_threshold", 0.0)) p.optString("name") to q else null
        }.sortedBy { it.second }
        val recentRows = rows("sales?select=receipt_number,total,status&business_id=eq.$id&order=sold_at.desc&limit=8")
        val recent = (0 until recentRows.length()).mapNotNull { i ->
            val x = recentRows.optJSONObject(i) ?: return@mapNotNull null
            Triple(x.optString("receipt_number"), x.optDouble("total"), x.optString("status"))
        }
        DashboardSnapshot(total(daySales,"total"),daySales.length(),total(monthSales,"total"),monthSales.length(),
            total(dayExpenses,"amount"),total(monthExpenses,"amount"),total(debts,"balance"),products.length(),low,recent)
    }


    suspend fun loadProducts(workspace: BusinessWorkspace): List<InventoryProduct> = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        val text = get("/rest/v1/products?select=id,name,sku,unit,purchase_price,selling_price,stock_quantity,low_stock_threshold,is_active&business_id=eq.${workspace.id}&order=name.asc", token)
        val array = JSONArray(text)
        (0 until array.length()).mapNotNull { i ->
            val p = array.optJSONObject(i) ?: return@mapNotNull null
            InventoryProduct(p.optString("id"),p.optString("name"),p.optString("sku"),p.optString("unit","unit"),
                p.optDouble("purchase_price"),p.optDouble("selling_price"),p.optDouble("stock_quantity"),
                p.optDouble("low_stock_threshold"),p.optBoolean("is_active",true))
        }
    }

    suspend fun createProduct(workspace: BusinessWorkspace, name: String, sku: String, unit: String, cost: Double, price: Double, stock: Double, threshold: Double) = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        val body = JSONObject().put("p_business_id",workspace.id).put("p_name",name).put("p_sku",sku)
            .put("p_unit",unit).put("p_purchase_price",cost).put("p_selling_price",price)
            .put("p_stock_quantity",stock).put("p_low_stock_threshold",threshold)
        post("/rest/v1/rpc/create_product_with_stock",body,token)
    }

    suspend fun adjustStock(workspace: BusinessWorkspace, productId: String, change: Double, reason: String, note: String) = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        val body = JSONObject().put("p_business_id",workspace.id).put("p_product_id",productId)
            .put("p_quantity_change",change).put("p_movement_type",reason).put("p_note",note)
        post("/rest/v1/rpc/adjust_product_stock",body,token)
    }

    suspend fun setProductActive(workspace: BusinessWorkspace, productId: String, active: Boolean) = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        val req = Request.Builder().url("$baseUrl/rest/v1/products?id=eq.$productId&business_id=eq.${workspace.id}")
            .header("apikey",apiKey).header("Authorization","Bearer $token").header("Content-Type","application/json")
            .patch(JSONObject().put("is_active",active).toString().toRequestBody("application/json".toMediaType())).build()
        execute(req)
    }


    suspend fun loadSaleCustomers(workspace: BusinessWorkspace): List<SaleCustomer> = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        val data = JSONArray(get("/rest/v1/customers?select=id,name,phone&business_id=eq.${workspace.id}&order=name.asc", token))
        (0 until data.length()).mapNotNull { i ->
            val c = data.optJSONObject(i) ?: return@mapNotNull null
            SaleCustomer(c.optString("id"), c.optString("name"), c.optString("phone"))
        }
    }

    suspend fun completeSale(workspace: BusinessWorkspace, items: List<Pair<String, Double>>, paymentMethod: String, amountPaid: Double?, discount: Double, customerId: String?, notes: String): SaleReceipt = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        if (workspace.role !in listOf("owner", "manager", "cashier")) throw IOException("You do not have permission to record sales.")
        val lines = JSONArray()
        items.forEach { (id, quantity) -> lines.put(JSONObject().put("product_id", id).put("quantity", quantity)) }
        val body = JSONObject().put("p_business_id", workspace.id).put("p_items", lines)
            .put("p_payment_method", paymentMethod).put("p_amount_paid", amountPaid ?: JSONObject.NULL)
            .put("p_discount", discount).put("p_customer_id", customerId ?: JSONObject.NULL)
            .put("p_notes", notes)
        val result = JSONObject(post("/rest/v1/rpc/complete_sale", body, token))
        SaleReceipt(result.optString("receipt_number"), result.optDouble("subtotal"), result.optDouble("discount"),
            result.optDouble("total"), result.optDouble("amount_paid"), result.optDouble("balance"))
    }

    private fun post(path: String, json: JSONObject, token: String): String {
        val req = Request.Builder().url(baseUrl+path).header("apikey",apiKey)
            .header("Authorization","Bearer $token").header("Content-Type","application/json")
            .post(json.toString().toRequestBody("application/json; charset=utf-8".toMediaType())).build()
        return execute(req)
    }

    suspend fun signOut() = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null)
        if (token != null) {
            try {
                val builder = Request.Builder().url("$baseUrl/auth/v1/logout")
                    .header("apikey", apiKey)
                    .header("Authorization", "Bearer $token")
                    .post("{}".toRequestBody("application/json".toMediaType()))
                http.newCall(builder.build()).execute().close()
            } catch (_: Exception) { }
        }
        clearSession()
    }

    private fun saveSession(json: JSONObject) {
        val user = json.optJSONObject("user")
        val access = json.optString("access_token")
        val refresh = json.optString("refresh_token")
        if (access.isBlank() || refresh.isBlank()) throw IOException("The server did not return a valid sign-in session.")
        prefs.edit()
            .putString("access_token", access)
            .putString("refresh_token", refresh)
            .putString("user_id", user?.optString("id") ?: prefs.getString("user_id", null))
            .putString("email", user?.optString("email") ?: prefs.getString("email", null))
            .apply()
    }

    private fun clearSession() {
        prefs.edit().clear().apply()
    }

    private fun get(path: String, token: String): String {
        val req = Request.Builder().url(baseUrl + path)
            .header("apikey", apiKey)
            .header("Authorization", "Bearer $token")
            .get().build()
        return execute(req)
    }

    private fun request(path: String, json: JSONObject): JSONObject {
        val body = json.toString().toRequestBody("application/json; charset=utf-8".toMediaType())
        val req = Request.Builder().url(baseUrl + path)
            .header("apikey", apiKey)
            .header("Content-Type", "application/json")
            .post(body).build()
        return JSONObject(execute(req))
    }

    private fun execute(req: Request): String {
        http.newCall(req).execute().use { response ->
            val body = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                val message = try {
                    val error = JSONObject(body)
                    error.optString("msg").ifBlank {
                        error.optString("message").ifBlank {
                            error.optString("error_description").ifBlank { "Request failed (${response.code})." }
                        }
                    }
                } catch (_: Exception) { "Request failed (${response.code})." }
                throw IOException(message)
            }
            return body
        }
    }
}
