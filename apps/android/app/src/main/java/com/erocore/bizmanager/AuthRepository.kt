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
            clearSession()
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
                            error.optString("error_description").ifBlank { "Request failed (\${response.code})." }
                        }
                    }
                } catch (_: Exception) { "Request failed (\${response.code})." }
                throw IOException(message)
            }
            return body
        }
    }
}
