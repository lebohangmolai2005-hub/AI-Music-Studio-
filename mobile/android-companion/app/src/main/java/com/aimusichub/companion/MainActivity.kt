package com.aimusichub.companion

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

private fun securePrefs(context: Context) = EncryptedSharedPreferences.create(
    context,
    "amh_private_prefs",
    MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = securePrefs(this)

        setContent {
            var serverUrl by remember { mutableStateOf(prefs.getString("server_url", "") ?: "") }
            var pairingToken by remember { mutableStateOf(prefs.getString("pairing_token", "") ?: "") }
            var connected by remember { mutableStateOf(serverUrl.isNotBlank()) }

            MaterialTheme(
                colorScheme = darkColorScheme(
                    background = Color(0xFF090C12),
                    surface = Color(0xFF101520),
                    primary = Color(0xFF10B981),
                    onPrimary = Color(0xFF052E16),
                )
            ) {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    if (!connected) {
                        Column(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(24.dp),
                            verticalArrangement = Arrangement.Center
                        ) {
                            Text("AI Music Hub", style = MaterialTheme.typography.headlineMedium, color = Color.White)
                            Spacer(Modifier.height(6.dp))
                            Text(
                                "Connect privately to your self-hosted AI Music Hub server over your LAN or Tailscale VPN.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color(0xFF94A3B8)
                            )
                            Spacer(Modifier.height(24.dp))
                            OutlinedTextField(
                                value = serverUrl,
                                onValueChange = { serverUrl = it },
                                label = { Text("Internal Server URL") },
                                placeholder = { Text("https://my-pc.tailnet.ts.net or http://192.168.1.50:3000") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(Modifier.height(12.dp))
                            OutlinedTextField(
                                value = pairingToken,
                                onValueChange = { pairingToken = it },
                                label = { Text("Private Pairing Token (optional)") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(Modifier.height(20.dp))
                            Button(
                                onClick = {
                                    val clean = serverUrl.trim().trimEnd('/')
                                    if (clean.startsWith("http://") || clean.startsWith("https://")) {
                                        prefs.edit()
                                            .putString("server_url", clean)
                                            .putString("pairing_token", pairingToken.trim())
                                            .apply()
                                        serverUrl = clean
                                        connected = true
                                    }
                                },
                                modifier = Modifier.fillMaxWidth().height(48.dp)
                            ) {
                                Text("Connect to My Hub")
                            }
                        }
                    } else {
                        Column(Modifier.fillMaxSize()) {
                            PrivateHubWebView(
                                url = serverUrl,
                                onOpenExternal = { externalUri ->
                                    startActivity(Intent(Intent.ACTION_VIEW, externalUri))
                                },
                                modifier = Modifier.weight(1f)
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp),
                                horizontalArrangement = Arrangement.End
                            ) {
                                TextButton(onClick = { connected = false }) {
                                    Text("Switch Server", color = Color(0xFF94A3B8))
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun PrivateHubWebView(
    url: String,
    onOpenExternal: (Uri) -> Unit,
    modifier: Modifier = Modifier
) {
    val allowedHost = remember(url) { Uri.parse(url).host.orEmpty() }
    AndroidView(
        modifier = modifier.fillMaxWidth(),
        factory = { context ->
            WebView(context).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.mediaPlaybackRequiresUserGesture = false
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                        val uri = request?.url ?: return false
                        val isSameHost = uri.host.equals(allowedHost, ignoreCase = true)
                        if (isSameHost) return false
                        if (uri.scheme == "http" || uri.scheme == "https") {
                            onOpenExternal(uri)
                            return true
                        }
                        return true
                    }
                }
                loadUrl(url)
            }
        }
    )
}
