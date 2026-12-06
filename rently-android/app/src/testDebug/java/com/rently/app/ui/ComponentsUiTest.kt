package com.rently.app.ui

import android.app.Application
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertWidthIsAtLeast
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.rently.app.core.designsystem.ContentWidth
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.PriceBreakdown
import com.rently.app.core.designsystem.ProductCard
import com.rently.app.core.designsystem.RentlyTheme
import com.rently.app.core.designsystem.StatusChip
import com.rently.app.core.designsystem.WidthClass
import com.rently.app.core.designsystem.widthClass
import com.rently.app.core.network.PriceLineDto
import com.rently.app.core.network.ProductSummaryDto
import com.rently.app.feature.common.ReportDialog
import com.rently.app.feature.onboarding.OnboardingScreen
import com.rently.app.navigation.RequireSignIn
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private val sample = ProductSummaryDto(
    id = "p1",
    name = "Hybrid city bicycle, 21 speed",
    rentalPricePaise = 25000,
    rentalUnit = "day",
    localityName = "Tambaram",
    distanceKm = 2.2,
    productRating = 4.0,
    productReviewCount = 3,
    hasVideo = true,
)

@RunWith(AndroidJUnit4::class)
@Config(sdk = [33], application = Application::class)
@GraphicsMode(GraphicsMode.Mode.LEGACY)
class ComponentsUiTest {
    @get:Rule val compose = createComposeRule()

    @Test fun productCardShowsKeyFactsAndActions() {
        var opened = 0
        var toggled = 0
        compose.setContent {
            RentlyTheme { ProductCard(sample, onClick = { opened++ }, saved = false, onToggleSave = { toggled++ }) }
        }
        compose.onNodeWithText("Hybrid city bicycle, 21 speed").assertIsDisplayed()
        compose.onNodeWithText("₹250").assertIsDisplayed()
        compose.onNodeWithText("Tambaram · 2.2 km").assertIsDisplayed()
        compose.onNodeWithText("Video").assertIsDisplayed()
        compose.onNodeWithContentDescription("Rated 4.0 from 3 reviews").assertIsDisplayed()
        compose.onNodeWithContentDescription("Save item").performClick()
        compose.onNodeWithTag("product_card").performClick()
        assertEquals(1, toggled)
        assertEquals(1, opened)
    }

    @Test fun errorStateOfflineRetries() {
        var retries = 0
        compose.setContent { RentlyTheme { ErrorState("Check your connection.", { retries++ }, offline = true) } }
        compose.onNodeWithText("You're offline").assertIsDisplayed()
        compose.onNodeWithText("Try again").performClick()
        assertEquals(1, retries)
    }

    @Test fun signInGateProtectsPrivateTabs() {
        var signIn = 0
        compose.setContent {
            RentlyTheme { RequireSignIn(false, "Your rentals", "Sign in to see bookings.", { signIn++ }) { Text("SECRET") } }
        }
        compose.onNodeWithText("SECRET").assertDoesNotExist()
        compose.onNodeWithText("Sign in or create account").performClick()
        assertEquals(1, signIn)
    }

    @Test fun signInGateShowsContentWhenSignedIn() {
        compose.setContent { RentlyTheme { RequireSignIn(true, "t", "b", {}) { Text("Bookings list") } } }
        compose.onNodeWithText("Bookings list").assertIsDisplayed()
    }

    @Test fun statusChipAndPriceBreakdown() {
        compose.setContent {
            RentlyTheme {
                androidx.compose.foundation.layout.Column {
                    StatusChip("PAYMENT_PENDING")
                    PriceBreakdown(
                        listOf(PriceLineDto("rental", "2 days x ₹250", 50000), PriceLineDto("deposit", "Refundable security deposit", 250000, refundable = true)),
                        "Total due now",
                        300000,
                    )
                }
            }
        }
        compose.onNodeWithText("Payment pending").assertIsDisplayed()
        compose.onNodeWithText("Refundable").assertIsDisplayed()
        compose.onNodeWithText("₹3,000").assertIsDisplayed()
    }

    @Test fun reportDialogRequiresAReason() {
        var sent: String? = null
        compose.setContent { RentlyTheme { ReportDialog("this listing", { r, _ -> sent = r }, {}) } }
        compose.onNodeWithText("Send report").assertIsNotEnabled()
        compose.onNodeWithText("Scam or fraud").performClick()
        compose.onNodeWithText("Send report").assertIsEnabled().performClick()
        assertEquals("fraud", sent)
    }

    @Test fun onboardingSkipAndNext() {
        var done = 0
        compose.setContent { RentlyTheme { OnboardingScreen(onDone = { done++ }) } }
        compose.onNodeWithText("Rent what you need, nearby").assertIsDisplayed()
        compose.onNodeWithText("Next").performClick()
        compose.waitForIdle()
        compose.onNodeWithText("Protected at every step").assertIsDisplayed()
        compose.onNodeWithText("Skip").performClick()
        assertEquals(1, done)
    }
}

/** Layout adapts to window size classes: phones, tablets/foldables and large screens. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [33], application = Application::class)
@GraphicsMode(GraphicsMode.Mode.LEGACY)
class ResponsiveUiTest {
    @get:Rule val compose = createComposeRule()

    private fun measuredClass(): WidthClass {
        var result: WidthClass? = null
        compose.setContent { result = widthClass() }
        compose.waitForIdle()
        return result!!
    }

    @Test @Config(qualifiers = "w360dp-h800dp")
    fun phoneIsCompact() = assertEquals(WidthClass.Compact, measuredClass())

    @Test @Config(qualifiers = "w700dp-h1000dp")
    fun foldableIsMedium() = assertEquals(WidthClass.Medium, measuredClass())

    @Test @Config(qualifiers = "w1280dp-h800dp")
    fun tabletLandscapeIsExpanded() = assertEquals(WidthClass.Expanded, measuredClass())

    @Test @Config(qualifiers = "w1280dp-h800dp")
    fun readingColumnIsCappedOnLargeScreens() {
        compose.setContent {
            RentlyTheme { ContentWidth(maxWidth = 680.dp) { Box(Modifier.fillMaxWidth().testTag("column")) } }
        }
        val bounds = compose.onNodeWithTag("column").getUnclippedBoundsInRoot()
        val width = bounds.right - bounds.left
        assertTrue("width $width", width <= 680.dp)
    }

    @Test @Config(qualifiers = "w360dp-h800dp")
    fun readingColumnUsesFullWidthOnPhones() {
        compose.setContent {
            RentlyTheme { ContentWidth(maxWidth = 680.dp) { Box(Modifier.fillMaxWidth().testTag("column")) } }
        }
        compose.onNodeWithTag("column").assertWidthIsAtLeast(359.dp)
    }
}
