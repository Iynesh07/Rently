package com.rently.app.navigation

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.automirrored.filled.EventNote
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.automirrored.outlined.EventNote
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material3.Icon
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfoV2
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffold
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffoldDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import com.rently.app.MainViewModel
import com.rently.app.core.designsystem.EmptyState
import com.rently.app.core.designsystem.LocalSnackbar
import com.rently.app.core.designsystem.PrimaryButton
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.network.ServerConfig
import com.rently.app.feature.auth.AuthScreen
import com.rently.app.feature.booking.BookingDetailScreen
import com.rently.app.feature.booking.BookingNav
import com.rently.app.feature.booking.BookingsScreen
import com.rently.app.feature.booking.ChatScreen
import com.rently.app.feature.booking.CheckoutScreen
import com.rently.app.feature.booking.ClaimRespondScreen
import com.rently.app.feature.booking.ClaimScreen
import com.rently.app.feature.booking.ConditionScreen
import com.rently.app.feature.booking.RequestScreen
import com.rently.app.feature.booking.ReviewScreen
import com.rently.app.feature.explore.ExploreScreen
import com.rently.app.feature.home.HomeScreen
import com.rently.app.feature.listing.LendScreen
import com.rently.app.feature.listing.ListingEditorScreen
import com.rently.app.feature.onboarding.OnboardingScreen
import com.rently.app.feature.product.ProductScreen
import com.rently.app.feature.profile.BusinessScreen
import com.rently.app.feature.profile.EditProfileScreen
import com.rently.app.feature.profile.NotificationsScreen
import com.rently.app.feature.profile.ProfileNav
import com.rently.app.feature.profile.ProfileScreen
import com.rently.app.feature.profile.SavedScreen
import com.rently.app.feature.profile.SettingsScreen
import com.rently.app.feature.profile.UserScreen
import com.rently.app.feature.profile.VerificationScreen
import kotlin.reflect.KClass

enum class TopLevel(val route: Any, val routeClass: KClass<*>, val label: String, val icon: ImageVector, val selectedIcon: ImageVector) {
    Home(HomeRoute, HomeRoute::class, "Home", Icons.Outlined.Home, Icons.Filled.Home),
    Explore(ExploreRoute(), ExploreRoute::class, "Search", Icons.Outlined.Search, Icons.Filled.Search),
    Bookings(BookingsRoute, BookingsRoute::class, "Rentals", Icons.AutoMirrored.Outlined.EventNote, Icons.AutoMirrored.Filled.EventNote),
    Lend(LendRoute, LendRoute::class, "Lend", Icons.Outlined.Storefront, Icons.Filled.Storefront),
    Profile(ProfileRoute, ProfileRoute::class, "Account", Icons.Outlined.AccountCircle, Icons.Filled.AccountCircle),
}

@Composable
fun RentlyApp(main: MainViewModel) {
    val settings by main.settings.collectAsStateWithLifecycle()
    val s = settings ?: return
    if (!s.onboardingDone) {
        OnboardingScreen(onDone = main::finishOnboarding)
        return
    }
    val snackbar = remember { SnackbarHostState() }
    val nav = rememberNavController()
    val session by main.session.collectAsStateWithLifecycle()
    val signedIn = session != null
    val link by main.pendingLink.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) {
        main.expired.collect { snackbar.showSnackbar("Your session expired. Please sign in again.") }
    }
    LaunchedEffect(link) {
        val route = DeepLinks.routeFor(link)
        if (route != null) runCatching { nav.navigate(route) }
        if (link != null) main.consumeLink()
    }
    NotificationPermission(signedIn && !s.notificationsAsked, main::markNotificationsAsked)

    val backStack by nav.currentBackStackEntryAsState()
    val destination = backStack?.destination
    val current = TopLevel.entries.firstOrNull { t -> destination?.hierarchy?.any { it.hasRoute(t.routeClass) } == true }
    // Top-level Explore opened from Home with a query behaves like a detail screen (has a back button).
    val isTopLevel = current != null && !(current == TopLevel.Explore && nav.previousBackStackEntry != null && backStack?.toRoute<ExploreRoute>()?.let { it.query != null || it.category != null } == true)
    val adaptive = currentWindowAdaptiveInfoV2()
    val baseType = NavigationSuiteScaffoldDefaults.calculateFromAdaptiveInfo(adaptive)
    val layoutType = if (!isTopLevel && baseType == NavigationSuiteType.NavigationBar) NavigationSuiteType.None else baseType

    CompositionLocalProvider(LocalSnackbar provides snackbar) {
        NavigationSuiteScaffold(
            layoutType = layoutType,
            navigationSuiteItems = {
                TopLevel.entries.forEach { t ->
                    val selected = current == t
                    item(
                        selected = selected,
                        onClick = { nav.navigateTopLevel(t) },
                        icon = { Icon(if (selected) t.selectedIcon else t.icon, contentDescription = null) },
                        label = { Text(t.label) },
                        modifier = Modifier.testTag("nav_${t.name}"),
                    )
                }
            },
        ) {
            RentlyNavHost(nav, signedIn, main)
        }
    }
}

private fun NavHostController.navigateTopLevel(t: TopLevel) {
    navigate(t.route) {
        popUpTo(graph.findStartDestination().id) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}

@Composable
private fun NotificationPermission(ask: Boolean, onAsked: () -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { onAsked() }
    LaunchedEffect(ask) { if (ask) launcher.launch(Manifest.permission.POST_NOTIFICATIONS) }
}

@Composable
private fun RentlyNavHost(nav: NavHostController, signedIn: Boolean, main: MainViewModel) {
    val signIn = { nav.navigate(AuthRoute()) }
    NavHost(nav, startDestination = HomeRoute, modifier = Modifier.fillMaxSize()) {
        composable<HomeRoute> {
            HomeScreen(
                onOpenProduct = { nav.navigate(ProductRoute(it)) },
                onSearch = { q, c -> nav.navigate(ExploreRoute(q, c)) },
                onOpenNotifications = { nav.navigate(NotificationsRoute) },
            )
        }
        composable<ExploreRoute> { entry ->
            val args = entry.toRoute<ExploreRoute>()
            val fromHome = (args.query != null || args.category != null) && nav.previousBackStackEntry != null
            ExploreScreen(onOpenProduct = { nav.navigate(ProductRoute(it)) }, onBack = if (fromHome) ({ nav.popBackStack() }) else null)
        }
        composable<BookingsRoute> {
            RequireSignIn(signedIn, "Your rentals", "Sign in to see requests, upcoming rentals and past bookings.", signIn) {
                BookingsScreen(onOpen = { nav.navigate(BookingRoute(it)) })
            }
        }
        composable<LendRoute> {
            RequireSignIn(signedIn, "Lend your things", "Sign in to list items, manage requests and see your earnings.", signIn) {
                LendScreen(onOpenListing = { nav.navigate(ListingEditorRoute(it)) }, onOpenRequests = { nav.navigateTopLevel(TopLevel.Bookings) })
            }
        }
        composable<ProfileRoute> {
            RequireSignIn(signedIn, "Your account", "Sign in or create an account to rent and lend safely.", signIn) {
                ProfileScreen(
                    ProfileNav(
                        onEdit = { nav.navigate(EditProfileRoute) },
                        onVerification = { nav.navigate(VerificationRoute) },
                        onBusiness = { nav.navigate(BusinessRoute) },
                        onSaved = { nav.navigate(SavedRoute) },
                        onNotifications = { nav.navigate(NotificationsRoute) },
                        onSettings = { nav.navigate(SettingsRoute) },
                        onPublicProfile = { nav.navigate(UserRoute(it)) },
                    ),
                )
            }
        }
        composable<AuthRoute> {
            AuthScreen(onDone = { nav.popBackStack() }, onBack = { nav.popBackStack() }, webUrl = main::webUrl)
        }
        composable<ProductRoute> {
            ProductScreen(
                onBack = { nav.popBackStack() },
                onRequest = { nav.navigate(RequestRoute(it)) },
                onOpenOwner = { nav.navigate(UserRoute(it)) },
                onOpenProduct = { nav.navigate(ProductRoute(it)) },
                onEditListing = { nav.navigate(ListingEditorRoute(it)) },
                onSignIn = signIn,
            )
        }
        composable<UserRoute> {
            UserScreen(onBack = { nav.popBackStack() }, onOpenProduct = { nav.navigate(ProductRoute(it)) }, signedIn = signedIn)
        }
        composable<RequestRoute> {
            RequestScreen(onBack = { nav.popBackStack() }, onCreated = { id ->
                nav.navigate(BookingRoute(id)) { popUpTo<RequestRoute> { inclusive = true } }
            })
        }
        composable<BookingRoute> {
            BookingDetailScreen(
                BookingNav(
                    onBack = { nav.popBackStack() },
                    onPay = { nav.navigate(CheckoutRoute(it)) },
                    onCondition = { id, stage -> nav.navigate(ConditionRoute(id, stage)) },
                    onRaiseClaim = { nav.navigate(ClaimRoute(it)) },
                    onRespondClaim = { id, claim -> nav.navigate(ClaimRespondRoute(id, claim)) },
                    onReview = { id, type -> nav.navigate(ReviewRoute(id, type)) },
                    onChat = { id, title -> nav.navigate(ChatRoute(id, title)) },
                    onOpenProduct = { nav.navigate(ProductRoute(it)) },
                    onOpenUser = { nav.navigate(UserRoute(it)) },
                ),
            )
        }
        composable<CheckoutRoute> { CheckoutScreen(onBack = { nav.popBackStack() }, onDone = { nav.popBackStack() }) }
        composable<ConditionRoute> { ConditionScreen(onBack = { nav.popBackStack() }, onDone = { nav.popBackStack() }) }
        composable<ClaimRoute> { ClaimScreen(onBack = { nav.popBackStack() }, onDone = { nav.popBackStack() }) }
        composable<ClaimRespondRoute> { ClaimRespondScreen(onBack = { nav.popBackStack() }, onDone = { nav.popBackStack() }) }
        composable<ReviewRoute> { ReviewScreen(onBack = { nav.popBackStack() }, onDone = { nav.popBackStack() }) }
        composable<ChatRoute> { ChatScreen(onBack = { nav.popBackStack() }) }
        composable<ListingEditorRoute> {
            ListingEditorScreen(onBack = { nav.popBackStack() }, onPreview = { nav.navigate(ProductRoute(it)) })
        }
        composable<NotificationsRoute> {
            NotificationsScreen(onBack = { nav.popBackStack() }, onOpenLink = { link -> DeepLinks.routeFor(link)?.let { nav.navigate(it) } })
        }
        composable<EditProfileRoute> { EditProfileScreen(onBack = { nav.popBackStack() }) }
        composable<VerificationRoute> { VerificationScreen(onBack = { nav.popBackStack() }) }
        composable<BusinessRoute> { BusinessScreen(onBack = { nav.popBackStack() }) }
        composable<SavedRoute> { SavedScreen(onBack = { nav.popBackStack() }, onOpenProduct = { nav.navigate(ProductRoute(it)) }) }
        composable<SettingsRoute> { SettingsScreen(onBack = { nav.popBackStack() }) }
    }
}

/** Gate for tabs that need an account; browsing stays open to guests. */
@Composable
fun RequireSignIn(signedIn: Boolean, title: String, body: String, onSignIn: () -> Unit, content: @Composable () -> Unit) {
    if (signedIn) {
        content()
        return
    }
    RentlyScaffold(contentWindowInsets = WindowInsets(0)) { padding ->
        Box(Modifier.fillMaxSize().padding(padding).testTag("sign_in_gate")) {
            EmptyState(Icons.Outlined.Lock, title, body) { PrimaryButton("Sign in or create account", onSignIn) }
        }
    }
}
