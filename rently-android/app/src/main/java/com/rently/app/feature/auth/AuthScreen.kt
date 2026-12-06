package com.rently.app.feature.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.rently.app.core.designsystem.BackTopBar
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.ContentWidth
import com.rently.app.core.designsystem.NoteCard
import com.rently.app.core.designsystem.NoteTone
import com.rently.app.core.designsystem.PasswordField
import com.rently.app.core.designsystem.PrimaryButton
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.RentlyTextField

@Composable
fun AuthScreen(onDone: () -> Unit, onBack: () -> Unit, webUrl: (String) -> String, vm: AuthViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LaunchedEffect(state.done) { if (state.done) onDone() }
    AuthContent(state, busy, vm, onBack, webUrl)
}

@Composable
internal fun AuthContent(state: AuthState, busy: Boolean, vm: AuthViewModel, onBack: () -> Unit, webUrl: (String) -> String) {
    val uri = LocalUriHandler.current
    val (title, subtitle, cta) = when (state.mode) {
        AuthMode.Login -> Triple("Welcome back", "Sign in to rent, lend and manage your bookings.", "Sign in")
        AuthMode.SignUp -> Triple("Create your account", "Join neighbours renting and lending safely.", "Create account")
        AuthMode.ConfirmSignUp -> Triple("Confirm your email", "Enter the 6-digit code we emailed to ${state.email}.", "Confirm and continue")
        AuthMode.CodeRequest -> Triple("Sign in with a code", "We'll email you a one-time code. No password needed.", "Email me a code")
        AuthMode.CodeVerify -> Triple("Enter your code", "Enter the code we emailed to ${state.email}.", "Sign in")
        AuthMode.Forgot -> Triple("Reset your password", "We'll email you a code to set a new password.", "Send reset code")
        AuthMode.ResetVerify -> Triple("Choose a new password", "Enter the code we emailed to ${state.email} and a new password.", "Save and sign in")
    }
    val back = {
        when (state.mode) {
            AuthMode.Login -> onBack()
            AuthMode.CodeVerify -> vm.setMode(AuthMode.CodeRequest)
            AuthMode.ResetVerify -> vm.setMode(AuthMode.Forgot)
            AuthMode.ConfirmSignUp -> vm.setMode(AuthMode.SignUp)
            else -> vm.setMode(AuthMode.Login)
        }
    }
    RentlyScaffold(topBar = { BackTopBar("", onBack = back) }) { padding ->
        ContentWidth(maxWidth = 480.dp, modifier = Modifier.padding(padding)) {
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(horizontal = 24.dp, vertical = 8.dp).testTag("auth_${state.mode.name}"),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Text(title, style = MaterialTheme.typography.headlineMedium)
                Text(subtitle, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(4.dp))
                state.info?.let { NoteCard(null, it, tone = NoteTone.Success) }
                state.error?.let { NoteCard(null, it, tone = NoteTone.Danger, modifier = Modifier.testTag("auth_error")) }

                if (state.mode == AuthMode.SignUp) {
                    RentlyTextField(
                        state.name, vm::setName, "Full name", error = state.errors["name"],
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                        modifier = Modifier.testTag("field_name"),
                    )
                }
                val emailEditable = state.mode in setOf(AuthMode.Login, AuthMode.SignUp, AuthMode.CodeRequest, AuthMode.Forgot)
                RentlyTextField(
                    state.email, vm::setEmail, "Email", error = state.errors["email"], enabled = emailEditable,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                    modifier = Modifier.testTag("field_email"),
                )
                if (state.mode in setOf(AuthMode.ConfirmSignUp, AuthMode.CodeVerify, AuthMode.ResetVerify)) {
                    RentlyTextField(
                        state.code, vm::setCode, "6-digit code", error = state.errors["code"],
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Next),
                        modifier = Modifier.testTag("field_code"),
                    )
                }
                if (state.mode in setOf(AuthMode.Login, AuthMode.SignUp, AuthMode.ResetVerify)) {
                    PasswordField(
                        state.password, vm::setPassword,
                        if (state.mode == AuthMode.Login) "Password" else "New password (10+ characters)",
                        error = state.errors["password"],
                        modifier = Modifier.testTag("field_password"),
                    )
                }
                PrimaryButton(cta, vm::submit, Modifier.fillMaxWidth().testTag("auth_submit"), loading = busy)

                when (state.mode) {
                    AuthMode.Login -> {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            TextButton(onClick = { vm.setMode(AuthMode.Forgot) }) { Text("Forgot password?") }
                            TextButton(onClick = { vm.setMode(AuthMode.CodeRequest) }) { Text("Email me a code") }
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("New to Rently?", style = MaterialTheme.typography.bodyMedium)
                            TextButton(onClick = { vm.setMode(AuthMode.SignUp) }, modifier = Modifier.testTag("go_signup")) { Text("Create an account") }
                        }
                    }
                    AuthMode.SignUp -> {
                        Text(
                            "By creating an account you agree to the Terms of Service and Privacy Policy.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Row {
                            TextButton(onClick = { uri.openUri(webUrl("terms")) }) { Text("Terms") }
                            TextButton(onClick = { uri.openUri(webUrl("privacy")) }) { Text("Privacy") }
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("Already have an account?", style = MaterialTheme.typography.bodyMedium)
                            TextButton(onClick = { vm.setMode(AuthMode.Login) }) { Text("Sign in") }
                        }
                    }
                    AuthMode.CodeVerify, AuthMode.ResetVerify, AuthMode.ConfirmSignUp ->
                        TextButton(onClick = vm::resend, enabled = !busy) { Text("Resend code") }
                    else -> TextButton(onClick = { vm.setMode(AuthMode.Login) }) { Text("Back to sign in") }
                }
                Spacer(Modifier.fillMaxWidth().height(24.dp))
            }
        }
    }
}
