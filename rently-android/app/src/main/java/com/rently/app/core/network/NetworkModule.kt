package com.rently.app.core.network

import android.content.Context
import com.rently.app.BuildConfig
import com.rently.app.core.datastore.EncryptedSessionPersistence
import com.rently.app.core.datastore.KeystoreCipher
import com.rently.app.core.datastore.SessionStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNamingStrategy
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.util.concurrent.TimeUnit
import javax.inject.Named
import javax.inject.Singleton

val RentlyJson: Json = Json {
    ignoreUnknownKeys = true
    namingStrategy = JsonNamingStrategy.SnakeCase
    coerceInputValues = true
    encodeDefaults = true
    explicitNulls = true
}

@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {

    @Provides @Singleton
    fun json(): Json = RentlyJson

    @Provides @Singleton
    fun sessionStore(@ApplicationContext context: Context, json: Json): SessionStore =
        SessionStore(EncryptedSessionPersistence(context, KeystoreCipher()), json)

    @Provides @Singleton @Named("base")
    fun baseClient(): OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
        .build()

    @Provides @Singleton
    fun apiClient(@Named("base") base: OkHttpClient, server: ServerConfig, sessions: SessionStore, json: Json): OkHttpClient {
        val refresher = TokenRefresher(base.newBuilder().addInterceptor(ServerRewriteInterceptor(server)).build(), server, json)
        return base.newBuilder()
            .addInterceptor(ServerRewriteInterceptor(server))
            .addInterceptor(ErrorInterceptor(json))
            .addInterceptor(AuthInterceptor(sessions))
            .apply {
                if (BuildConfig.DEBUG) {
                    addInterceptor(
                        HttpLoggingInterceptor().apply {
                            level = HttpLoggingInterceptor.Level.BASIC
                            redactHeader("Authorization")
                        },
                    )
                }
            }
            .authenticator(TokenAuthenticator(sessions, refresher))
            .build()
    }

    @Provides @Singleton @Named("media")
    fun mediaClient(@Named("base") base: OkHttpClient, server: ServerConfig): OkHttpClient =
        base.newBuilder().addInterceptor(MediaRewriteInterceptor(server)).build()

    @Provides @Singleton
    fun retrofit(client: OkHttpClient, json: Json): Retrofit = Retrofit.Builder()
        .baseUrl(ServerConfig.PLACEHOLDER_BASE)
        .client(client)
        .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
        .build()

    @Provides @Singleton
    fun api(retrofit: Retrofit): RentlyApi = retrofit.create(RentlyApi::class.java)
}
