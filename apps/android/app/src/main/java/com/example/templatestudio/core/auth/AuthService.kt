package com.example.templatestudio.core.auth

import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.example.templatestudio.AppConfig
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseException
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.OAuthProvider
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.tasks.await

/** A sign-in failure with the message to show. */
class AuthFailure(message: String) : Exception(message)

/** Firebase Auth: email and password, Google (Credential Manager) and Apple (Firebase's web flow). */
class AuthService(private val auth: FirebaseAuth = FirebaseAuth.getInstance()) {
    private val _user = MutableStateFlow(auth.currentUser)
    val user: StateFlow<FirebaseUser?> = _user.asStateFlow()

    init {
        auth.addAuthStateListener { _user.value = it.currentUser }
    }

    /** An ID token for the API, refreshed by Firebase when it's close to expiring. Null when signed out. */
    suspend fun idToken(): String? = wrap { auth.currentUser?.getIdToken(false)?.await()?.token }

    suspend fun signIn(email: String, password: String) {
        wrap { auth.signInWithEmailAndPassword(email.trim(), password).await() }
    }

    suspend fun createAccount(email: String, password: String) {
        wrap { auth.createUserWithEmailAndPassword(email.trim(), password).await().user?.sendEmailVerification()?.await() }
    }

    /** False for an email account that hasn't opened its verification link yet. */
    val emailVerified: Boolean get() = auth.currentUser?.isEmailVerified == true

    suspend fun sendVerificationEmail() {
        wrap { auth.currentUser?.sendEmailVerification()?.await() }
    }

    /** Picks up a verification done in the browser: reloads the user and gets a token carrying `email_verified`. */
    suspend fun refreshVerification() {
        wrap {
            val user = auth.currentUser ?: return@wrap
            user.reload().await()
            user.getIdToken(true).await()
        }
    }

    /** Google through Credential Manager. Returns quietly when the user cancels. */
    suspend fun signInWithGoogle(activity: Activity) {
        val clientId = AppConfig.googleWebClientId
            ?: throw AuthFailure("Google sign-in isn't configured for this build. Set studio.googleWebClientId (see the README).")
        val option = GetGoogleIdOption.Builder().setFilterByAuthorizedAccounts(false).setServerClientId(clientId).build()
        val result = try {
            CredentialManager.create(activity).getCredential(activity, GetCredentialRequest.Builder().addCredentialOption(option).build())
        } catch (_: GetCredentialCancellationException) {
            return
        } catch (_: NoCredentialException) {
            throw AuthFailure("No Google account is signed in on this device.")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            throw AuthFailure("Google sign-in didn't work: ${e.message}")
        }
        val credential = result.credential
        if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            throw AuthFailure("Google didn't return a sign-in token. Please try again.")
        }
        val idToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
        wrap { auth.signInWithCredential(GoogleAuthProvider.getCredential(idToken, null)).await() }
    }

    /** Sign in with Apple through Firebase's web flow. Returns quietly when the user cancels. */
    suspend fun signInWithApple(activity: Activity) {
        val provider = OAuthProvider.newBuilder("apple.com").setScopes(listOf("email", "name")).build()
        try {
            auth.pendingAuthResult?.await() ?: auth.startActivityForSignInWithProvider(activity, provider).await()
        } catch (e: FirebaseException) {
            if ((e as? FirebaseAuthException)?.errorCode == "ERROR_WEB_CONTEXT_CANCELED") return
            val hint = if (AppConfig.emulatorHost != null) " Apple needs a real Firebase project; use email on the emulator." else ""
            throw AuthFailure("Sign in with Apple didn't work: ${e.message}$hint")
        }
    }

    fun signOut() = auth.signOut()

    private suspend fun <T> wrap(block: suspend () -> T): T = try {
        block()
    } catch (e: FirebaseAuthException) {
        throw AuthFailure(friendly(e))
    } catch (e: FirebaseException) {
        // Against the emulator, a refused connection arrives as a generic internal error.
        val host = AppConfig.emulatorHost
        throw AuthFailure(
            when {
                host != null -> "Couldn't reach the Auth emulator at $host:${AppConfig.EMULATOR_AUTH_PORT}. Is it running?"
                e is FirebaseNetworkException -> "Couldn't reach the sign-in service. Check your connection and try again."
                else -> e.message ?: "Something went wrong. Please try again."
            }
        )
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        throw AuthFailure(e.message ?: "Something went wrong. Please try again.")
    }

    private fun friendly(e: FirebaseAuthException): String = when (e.errorCode) {
        "ERROR_WRONG_PASSWORD", "ERROR_INVALID_CREDENTIAL", "ERROR_USER_NOT_FOUND" -> "That email and password don't match."
        "ERROR_EMAIL_ALREADY_IN_USE" -> "An account with this email already exists. Sign in instead."
        "ERROR_WEAK_PASSWORD" -> "Use at least 6 characters for your password."
        "ERROR_INVALID_EMAIL" -> "That email doesn't look right."
        "ERROR_TOO_MANY_REQUESTS" -> "Too many tries. Please wait a moment."
        else -> e.message ?: "Something went wrong. Please try again."
    }
}
