package com.rently.app.core.ui

import app.cash.turbine.test
import com.rently.app.core.network.ApiException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

@OptIn(ExperimentalCoroutinesApi::class)
class PagerTest {
    @Test fun `loads pages and appends without duplicates`() = runTest {
        val pager = Pager(this) { page ->
            when (page) {
                1 -> PageResult(listOf("a", "b"), hasMore = true, total = 3)
                else -> PageResult(listOf("b", "c"), hasMore = false, total = 3)
            }
        }
        pager.refresh()
        advanceUntilIdle()
        assertEquals(listOf("a", "b"), pager.state.value.items)
        assertTrue(pager.state.value.hasMore)
        pager.loadMore()
        advanceUntilIdle()
        assertEquals(listOf("a", "b", "c"), pager.state.value.items)
        assertFalse(pager.state.value.hasMore)
        pager.loadMore() // no-op at the end
        advanceUntilIdle()
        assertEquals(2, pager.state.value.page)
    }

    @Test fun `exposes offline and server errors`() = runTest {
        var fail: Exception? = IOException("offline")
        val pager = Pager(this) { fail?.let { throw it }; PageResult(listOf(1), hasMore = false) }
        pager.refresh()
        advanceUntilIdle()
        assertTrue(pager.state.value.offline)
        assertTrue(pager.state.value.error!!.contains("Can't reach Rently"))

        fail = ApiException(500, "internal", "Something went wrong. Please try again.")
        pager.retry()
        advanceUntilIdle()
        assertFalse(pager.state.value.offline)
        assertEquals("Something went wrong. Please try again.", pager.state.value.error)

        fail = null
        pager.retry()
        advanceUntilIdle()
        assertEquals(listOf(1), pager.state.value.items)
        assertEquals(null, pager.state.value.error)
    }

    @Test fun `cached pages disable load more`() = runTest {
        val pager = Pager(this) { PageResult(listOf(1, 2), hasMore = true, fromCache = true) }
        pager.state.test {
            assertTrue(awaitItem().initialLoading)
            pager.refresh()
            var s = awaitItem()
            while (s.items.isEmpty()) s = awaitItem()
            assertTrue(s.fromCache)
            assertFalse(s.hasMore)
            cancelAndIgnoreRemainingEvents()
        }
    }
}
