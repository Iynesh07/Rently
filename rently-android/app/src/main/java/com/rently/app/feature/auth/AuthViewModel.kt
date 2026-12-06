package com.rently.app.feature.auth

import androidx.lifecycle.SavedStateHandle
import androidx.navigation.toRoute
import com.rently.app.core.network.ErrorMessages
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.core.util.Validation
import com.rently.app.data.AuthRepository
import com.rently.app.navigation.AuthRoute
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import javax.inject.Inject

enum class AuthMode { Login, SignUp, ConfirmSignUp, CodeRequest, CodeVerify, Forgot, ResetVerify }

data class AuthState(
    val mode: AuthMode = AuthMode.Login,
    val name: String = "",
    val email: String = "",
    val password: String = "",
    val code: String = "",
    val showPassword: Boolean = false,
    val errors: Map<String, String> = emptyMap(),
    val info: String? = null,
    val error: String? = null,
    val done: Boolean = false,
)

@HiltViewModel
class AuthViewModel @Inject constructor(
    private val auth: AuthRepository,
    savedState: SavedStateHandle,
) : RentlyViewModel() {

    private val initialMode = runCatching { savedState.toRoute<AuthRoute>().mode }.getOrDefault("login")
    private val _state = MutableStateFlow(AuthState(mode = if (initialMode == "signup") AuthMode.SignUp else AuthMode.Login))
    val state: StateFlow<AuthState> = _state.asStateFlow()

    fun setMode(mode: AuthMode) = _state.update { it.copy(mode = mode, errors = emptyMap(), error = null, info = null, code = "") }
    fun setName(v: String) = _state.update { it.copy(name = v.take(120), errors = it.errors - "name") }
    fun setEmail(v: String) = _state.update { it.copy(email = v.take(254).trim(), errors = it.errors - "email") }
    fun setPassword(v: String) = _state.update { it.copy(password = v.take(72), errors = it.errors - "password") }
    fun setCode(v: String) = _state.update { it.copy(code = v.filter(Char::isDigit).take(10), errors = it.errors - "code") }
    fun togglePassword() = _state.update { it.copy(showPassword = !it.showPassword) }

    fun submit() {
        val s = _state.value
        val errors = validate(s)
        if (errors.isNotEmpty()) {
            _state.update { it.copy(errors = errors) }
            return
        }
        _state.update { it.copy(error = null) }
        action(onError = { e -> _state.update { it.copy(error = ErrorMessages.from(e)) } }) {
            when (s.mode) {
                AuthMode.Login -> {
                    auth.login(s.email, s.password)
                    _state.update { it.copy(done = true) }
                }
                AuthMode.SignUp -> {
                    val msg = auth.signUp(s.name, s.email, s.password)
                    _state.update { it.copy(mode = AuthMode.ConfirmSignUp, info = msg, code = "") }
                }
                AuthMode.ConfirmSignUp -> {
                    auth.verifyEmailCode(s.email, s.code, "signup")
                    _state.update { it.copy(done = true) }
                }
                AuthMode.CodeRequest -> {
                    val msg = auth.sendEmailCode(s.email)
                    _state.update { it.copy(mode = AuthMode.CodeVerify, info = msg, code = "") }
                }
                AuthMode.CodeVerify -> {
                    auth.verifyEmailCode(s.email, s.code, "email")
                    _state.update { it.copy(done = true) }
                }
                AuthMode.Forgot -> {
                    val msg = auth.requestPasswordReset(s.email)
                    _state.update { it.copy(mode = AuthMode.ResetVerify, info = msg, code = "", password = "") }
                }
                AuthMode.ResetVerify -> {
                    auth.resetPassword(s.email, s.code, s.password)
                    _state.update { it.copy(done = true) }
                }
            }
        }
    }

    fun resend() {
        val s = _state.value
        action(success = "We sent a new code.") {
            when (s.mode) {
                AuthMode.CodeVerify -> auth.sendEmailCode(s.email)
                AuthMode.ResetVerify -> auth.requestPasswordReset(s.email)
                AuthMode.ConfirmSignUp -> auth.sendEmailCode(s.email)
                else -> Unit
            }
        }
    }

    companion object {
        fun validate(s: AuthState): Map<String, String> = buildMap {
            Validation.email(s.email)?.let { put("email", it) }
            when (s.mode) {
                AuthMode.Login -> if (s.password.isEmpty()) put("password", "Enter your password")
                AuthMode.SignUp -> {
                    Validation.fullName(s.name)?.let { put("name", it) }
                    Validation.password(s.password)?.let { put("password", it) }
                }
                AuthMode.ConfirmSignUp, AuthMode.CodeVerify -> Validation.otp(s.code)?.let { put("code", it) }
                AuthMode.ResetVerify -> {
                    Validation.otp(s.code)?.let { put("code", it) }
                    Validation.password(s.password)?.let { put("password", it) }
                }
                AuthMode.CodeRequest, AuthMode.Forgot -> Unit
            }
        }
    }
}
