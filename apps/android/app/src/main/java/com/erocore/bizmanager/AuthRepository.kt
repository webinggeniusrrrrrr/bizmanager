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

data class TransactionRow(val id:String,val receipt:String,val total:Double,val paid:Double,val status:String,val method:String,val soldAt:String,val notes:String,val customer:String)
data class CustomerRecord(val id:String,val name:String,val phone:String,val email:String,val notes:String)
data class DebtRow(val id:String,val customer:String,val original:Double,val balance:Double,val dueDate:String,val status:String)
data class ExpenseRecord(val id:String,val category:String,val description:String,val amount:Double,val method:String,val date:String)
data class ActivityRecord(val id:String,val actorId:String,val action:String,val entityType:String,val details:String,val createdAt:String)
data class MemberRecord(val id:String,val userId:String,val role:String,val createdAt:String)

data class ProductAnalysisSale(val id: String, val soldAt: String, val status: String, val total: Double)
data class ProductAnalysisItem(val productId: String?, val saleId: String, val quantity: Double, val lineTotal: Double, val unitCost: Double)
data class ProductAnalysisSnapshot(val sales: List<ProductAnalysisSale>, val items: List<ProductAnalysisItem>)
data class PaymentSlipRecord(val id: String, val code: String, val total: Double, val status: String, val createdAt: String, val expiresAt: String)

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
            InventoryProduct(p.optString("id"),p.optString("name"),p.optString("sku").takeUnless { it=="null" } ?: "",p.optString("unit").takeUnless { it.isBlank() || it=="null" } ?: "unit",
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


    suspend fun loadTransactions(w: BusinessWorkspace): List<TransactionRow> = withContext(Dispatchers.IO) {
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        val a=JSONArray(get("/rest/v1/sales?select=id,receipt_number,total,amount_paid,status,payment_method,sold_at,notes,customer_id&business_id=eq."+w.id+"&order=sold_at.desc&limit=250",t))
        val cs=runCatching{loadSaleCustomers(w).associateBy{it.id}}.getOrDefault(emptyMap())
        (0 until a.length()).mapNotNull{i->a.optJSONObject(i)?.let{x->
            val cid=x.optString("customer_id")
            TransactionRow(x.optString("id"),x.optString("receipt_number"),x.optDouble("total"),x.optDouble("amount_paid"),x.optString("status"),x.optString("payment_method"),x.optString("sold_at"),x.optString("notes"),cs[cid]?.name.orEmpty())
        }}
    }
    suspend fun loadCustomers(w:BusinessWorkspace):List<CustomerRecord> = withContext(Dispatchers.IO){
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        val a=JSONArray(get("/rest/v1/customers?select=id,name,phone,email,notes&business_id=eq."+w.id+"&order=name.asc",t))
        (0 until a.length()).mapNotNull{i->a.optJSONObject(i)?.let{x->CustomerRecord(x.optString("id"),x.optString("name"),x.optString("phone"),x.optString("email"),x.optString("notes"))}}
    }
    suspend fun createCustomer(w:BusinessWorkspace,name:String,phone:String,email:String,notes:String)=withContext(Dispatchers.IO){
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        insert("/rest/v1/customers",JSONObject().put("business_id",w.id).put("name",name).put("phone",phone).put("email",email).put("notes",notes),t)
    }
    suspend fun loadDebts(w:BusinessWorkspace):List<DebtRow> = withContext(Dispatchers.IO){
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        val a=JSONArray(get("/rest/v1/customer_debts?select=id,original_amount,balance,due_date,status,customers(name)&business_id=eq."+w.id+"&status=in.(open,partially_paid)&order=created_at.desc",t))
        (0 until a.length()).mapNotNull{i->a.optJSONObject(i)?.let{x->DebtRow(x.optString("id"),x.optJSONObject("customers")?.optString("name").orEmpty(),x.optDouble("original_amount"),x.optDouble("balance"),x.optString("due_date"),x.optString("status"))}}
    }
    suspend fun recordDebtPayment(w:BusinessWorkspace,id:String,amount:Double,method:String,note:String)=withContext(Dispatchers.IO){
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        post("/rest/v1/rpc/record_debt_payment",JSONObject().put("p_business_id",w.id).put("p_debt_id",id).put("p_amount",amount).put("p_payment_method",method).put("p_note",note),t)
    }
    suspend fun loadExpenses(w:BusinessWorkspace):List<ExpenseRecord> = withContext(Dispatchers.IO){
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        val a=JSONArray(get("/rest/v1/expenses?select=id,category,description,amount,payment_method,expense_date&business_id=eq."+w.id+"&order=expense_date.desc&limit=250",t))
        (0 until a.length()).mapNotNull{i->a.optJSONObject(i)?.let{x->ExpenseRecord(x.optString("id"),x.optString("category"),x.optString("description"),x.optDouble("amount"),x.optString("payment_method"),x.optString("expense_date"))}}
    }
    suspend fun createExpense(w:BusinessWorkspace,category:String,description:String,amount:Double,method:String,date:String)=withContext(Dispatchers.IO){
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        val body=JSONObject().put("business_id",w.id).put("category",category).put("description",description).put("amount",amount).put("payment_method",method).put("expense_date",date)
        prefs.getString("user_id",null)?.let{body.put("recorded_by",it)}
        insert("/rest/v1/expenses",body,t)
    }
    suspend fun loadActivity(w:BusinessWorkspace):List<ActivityRecord> = withContext(Dispatchers.IO){
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        val a=JSONArray(get("/rest/v1/business_activity_logs?select=id,actor_id,action,entity_type,details,created_at&business_id=eq."+w.id+"&order=created_at.desc&limit=200",t))
        (0 until a.length()).mapNotNull{i->a.optJSONObject(i)?.let{x->ActivityRecord(x.optString("id"),x.optString("actor_id"),x.optString("action"),x.optString("entity_type"),x.optJSONObject("details")?.toString().orEmpty(),x.optString("created_at"))}}
    }
    suspend fun loadMembers(w:BusinessWorkspace):List<MemberRecord> = withContext(Dispatchers.IO){
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        val a=JSONArray(get("/rest/v1/business_members?select=id,user_id,role,created_at&business_id=eq."+w.id+"&order=created_at.asc",t))
        (0 until a.length()).mapNotNull{i->a.optJSONObject(i)?.let{x->MemberRecord(x.optString("id"),x.optString("user_id"),x.optString("role"),x.optString("created_at"))}}
    }
    suspend fun loadBusinessSettings(w:BusinessWorkspace):JSONObject=withContext(Dispatchers.IO){
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        JSONArray(get("/rest/v1/businesses?select=phone,email,address,receipt_footer,receipt_show_phone,receipt_show_address,receipt_show_email&id=eq."+w.id+"&limit=1",t)).optJSONObject(0)?:JSONObject()
    }
    suspend fun updateBusinessSettings(w:BusinessWorkspace,phone:String,email:String,address:String,footer:String,sp:Boolean,sa:Boolean,se:Boolean)=withContext(Dispatchers.IO){
        val t=prefs.getString("access_token",null)?:throw IOException("Please sign in again.")
        val body=JSONObject().put("phone",phone).put("email",email).put("address",address).put("receipt_footer",footer).put("receipt_show_phone",sp).put("receipt_show_address",sa).put("receipt_show_email",se)
        val req=Request.Builder().url(baseUrl+"/rest/v1/businesses?id=eq."+w.id).header("apikey",apiKey).header("Authorization","Bearer "+t).header("Content-Type","application/json").patch(body.toString().toRequestBody("application/json".toMediaType())).build()
        execute(req)
    }

    suspend fun loadSubscription(w: BusinessWorkspace): JSONObject = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        val rows = JSONArray(get("/rest/v1/business_subscriptions?select=plan_code,status,trial_started_at,trial_ends_at,current_period_start,current_period_end&business_id=eq.${w.id}&limit=1", token))
        rows.optJSONObject(0) ?: JSONObject()
    }

    suspend fun hasWorkspaceAccess(w: BusinessWorkspace): Boolean = withContext(Dispatchers.IO) {
        val details = loadSubscription(w)
        val now = java.time.Instant.now()
        val status = details.optString("status", "expired")
        val trialEnd = details.optString("trial_ends_at")
        val paidEnd = details.optString("current_period_end")
        val trialValid = status == "trialing" && trialEnd.isNotBlank() &&
            runCatching { java.time.Instant.parse(trialEnd).isAfter(now) }.getOrDefault(false)
        val paidValid = status == "active" && paidEnd.isNotBlank() &&
            runCatching { java.time.Instant.parse(paidEnd).isAfter(now) }.getOrDefault(false)
        trialValid || paidValid
    }

    fun loadAssistantHistory(businessId: String): String =
        prefs.getString("assistant_history_$businessId", "[]") ?: "[]"

    fun saveAssistantHistory(businessId: String, value: String) {
        prefs.edit().putString("assistant_history_$businessId", value.take(24000)).apply()
    }

    suspend fun loadProductAnalysis(w: BusinessWorkspace): ProductAnalysisSnapshot = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        val zone = java.time.ZoneId.of("Africa/Lagos")
        val since = java.time.LocalDate.now(zone).minusMonths(11).withDayOfMonth(1).atStartOfDay(zone).toInstant().toString()
        val salesJson = JSONArray(get("/rest/v1/sales?select=id,sold_at,status,total&business_id=eq.${w.id}&sold_at=gte.$since&limit=10000", token))
        val itemsJson = JSONArray(get("/rest/v1/sale_items?select=product_id,sale_id,quantity,line_total,unit_cost&business_id=eq.${w.id}&limit=20000", token))
        val sales = (0 until salesJson.length()).mapNotNull { i ->
            salesJson.optJSONObject(i)?.let { ProductAnalysisSale(it.optString("id"), it.optString("sold_at"), it.optString("status"), it.optDouble("total")) }
        }
        val items = (0 until itemsJson.length()).mapNotNull { i ->
            itemsJson.optJSONObject(i)?.let { row ->
                val productId = if (row.isNull("product_id")) null else row.optString("product_id")
                ProductAnalysisItem(productId, row.optString("sale_id"), row.optDouble("quantity"), row.optDouble("line_total"), row.optDouble("unit_cost"))
            }
        }
        ProductAnalysisSnapshot(sales, items)
    }

    suspend fun loadPaymentSlips(w: BusinessWorkspace): List<PaymentSlipRecord> = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        val rows = JSONArray(get("/rest/v1/payment_slips?select=id,slip_code,total,status,created_at,expires_at&business_id=eq.${w.id}&order=created_at.desc&limit=100", token))
        (0 until rows.length()).mapNotNull { i ->
            rows.optJSONObject(i)?.let { row ->
                PaymentSlipRecord(row.optString("id"), row.optString("slip_code"), row.optDouble("total"),
                    row.optString("status"), row.optString("created_at"), row.optString("expires_at"))
            }
        }
    }

    suspend fun createPaymentSlip(w: BusinessWorkspace, items: List<Pair<String, Double>>): PaymentSlipRecord = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        if (w.role !in listOf("owner", "manager", "cashier")) throw IOException("You do not have permission to create payment slips.")
        val lines = JSONArray()
        items.forEach { (id, quantity) ->
            lines.put(JSONObject().put("product_id", id).put("quantity", quantity).put("unit_type", "unit").put("size_type", ""))
        }
        val result = JSONObject(post("/rest/v1/rpc/create_payment_slip", JSONObject().put("p_business_id", w.id).put("p_items", lines), token))
        PaymentSlipRecord(result.optString("id"), result.optString("slip_code"), result.optDouble("total"),
            result.optString("status", "pending"), result.optString("created_at"), result.optString("expires_at"))
    }

    suspend fun payPaymentSlip(w: BusinessWorkspace, code: String, method: String) = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: throw IOException("Please sign in again.")
        if (w.role !in listOf("owner", "manager", "cashier")) throw IOException("You do not have permission to collect payment.")
        post("/rest/v1/rpc/pay_payment_slip", JSONObject().put("p_business_id", w.id).put("p_slip_code", code).put("p_payment_method", method), token)
    }

    private fun insert(path:String,json:JSONObject,token:String):String{
        val req=Request.Builder().url(baseUrl+path).header("apikey",apiKey).header("Authorization","Bearer "+token).header("Content-Type","application/json").header("Prefer","return=minimal").post(json.toString().toRequestBody("application/json".toMediaType())).build()
        return execute(req)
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

    /**
     * Executes an API request and transparently refreshes the Supabase session once
     * when an access token has expired. Refresh requests themselves are never retried.
     */
    private fun execute(req: Request): String {
        val first = http.newCall(req).execute()
        if (first.code != 401 || req.url.encodedPath == "/auth/v1/token") {
            return readResponse(first)
        }

        // Consume and close the unauthorized response before attempting token refresh.
        val unauthorizedBody = first.body?.string().orEmpty()
        first.close()

        val refreshToken = prefs.getString("refresh_token", null)
            ?: throw IOException("Your session has expired. Please sign in again.")
        val refreshBody = JSONObject().put("refresh_token", refreshToken)
            .toString().toRequestBody("application/json; charset=utf-8".toMediaType())
        val refreshRequest = Request.Builder()
            .url("$baseUrl/auth/v1/token?grant_type=refresh_token")
            .header("apikey", apiKey)
            .header("Content-Type", "application/json")
            .post(refreshBody)
            .build()

        val refreshed = try {
            val response = http.newCall(refreshRequest).execute()
            val raw = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                clearSession()
                val message = try {
                    val error = JSONObject(raw)
                    error.optString("msg").ifBlank {
                        error.optString("message").ifBlank {
                            error.optString("error_description").ifBlank { "Your session has expired. Please sign in again." }
                        }
                    }
                } catch (_: Exception) { "Your session has expired. Please sign in again." }
                throw IOException(message)
            }
            JSONObject(raw)
        } catch (error: Exception) {
            if (error is IOException && error.message?.contains("session has expired", true) == true) throw error
            throw IOException("Unable to refresh your session. Check your internet connection and try again.", error)
        }

        saveSession(refreshed)
        val newAccessToken = refreshed.optString("access_token")
        if (newAccessToken.isBlank()) {
            clearSession()
            throw IOException("Your session has expired. Please sign in again.")
        }

        val retry = req.newBuilder()
            .header("Authorization", "Bearer $newAccessToken")
            .build()
        return readResponse(http.newCall(retry).execute())
    }

    private fun readResponse(response: okhttp3.Response): String {
        response.use {
            val body = it.body?.string().orEmpty()
            if (!it.isSuccessful) {
                val message = try {
                    val error = JSONObject(body)
                    error.optString("msg").ifBlank {
                        error.optString("message").ifBlank {
                            error.optString("error_description").ifBlank { "Request failed (${it.code})." }
                        }
                    }
                } catch (_: Exception) { "Request failed (${it.code})." }
                throw IOException(message)
            }
            return body
        }
    }
}
