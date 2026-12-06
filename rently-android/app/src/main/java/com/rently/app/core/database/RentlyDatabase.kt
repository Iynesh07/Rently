package com.rently.app.core.database

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import kotlinx.coroutines.flow.Flow
import javax.inject.Singleton

/** Saved items are a device-local wishlist (the backend has no wishlist endpoint). */
@Entity(tableName = "saved_products")
data class SavedProductEntity(
    @PrimaryKey val id: String,
    val name: String,
    val imageUrl: String?,
    val pricePaise: Long?,
    val unit: String?,
    val localityName: String?,
    val savedAt: Long,
)

@Entity(tableName = "recent_products")
data class RecentProductEntity(
    @PrimaryKey val id: String,
    val name: String,
    val imageUrl: String?,
    val pricePaise: Long?,
    val unit: String?,
    val viewedAt: Long,
)

/** Last successful responses kept for offline display (config, home feed). */
@Entity(tableName = "cache")
data class CacheEntity(@PrimaryKey val key: String, val json: String, val updatedAt: Long)

@Dao
interface LibraryDao {
    @Query("SELECT * FROM saved_products ORDER BY savedAt DESC")
    fun saved(): Flow<List<SavedProductEntity>>

    @Query("SELECT EXISTS(SELECT 1 FROM saved_products WHERE id = :id)")
    fun isSaved(id: String): Flow<Boolean>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun save(item: SavedProductEntity)

    @Query("DELETE FROM saved_products WHERE id = :id")
    suspend fun unsave(id: String)

    @Query("SELECT * FROM recent_products ORDER BY viewedAt DESC LIMIT 30")
    fun recent(): Flow<List<RecentProductEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun addRecent(item: RecentProductEntity)

    @Query("DELETE FROM recent_products WHERE id NOT IN (SELECT id FROM recent_products ORDER BY viewedAt DESC LIMIT 30)")
    suspend fun trimRecent()

    @Query("DELETE FROM recent_products")
    suspend fun clearRecent()
}

@Dao
interface CacheDao {
    @Query("SELECT * FROM cache WHERE `key` = :key")
    suspend fun get(key: String): CacheEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun put(entry: CacheEntity)

    @Query("DELETE FROM cache")
    suspend fun clear()
}

@Database(entities = [SavedProductEntity::class, RecentProductEntity::class, CacheEntity::class], version = 1, exportSchema = true)
abstract class RentlyDatabase : RoomDatabase() {
    abstract fun library(): LibraryDao
    abstract fun cache(): CacheDao
}

@Module
@InstallIn(SingletonComponent::class)
object DatabaseModule {
    @Provides @Singleton
    fun database(@ApplicationContext context: Context): RentlyDatabase =
        Room.databaseBuilder(context, RentlyDatabase::class.java, "rently.db").fallbackToDestructiveMigration(dropAllTables = true).build()

    @Provides fun libraryDao(db: RentlyDatabase): LibraryDao = db.library()
    @Provides fun cacheDao(db: RentlyDatabase): CacheDao = db.cache()
}
