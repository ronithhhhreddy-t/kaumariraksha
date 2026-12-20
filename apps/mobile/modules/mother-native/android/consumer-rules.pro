# Keep WorkManager, Room WorkDatabase, and Kaumari Raksha native classes under R8 release shrinking
-keep class androidx.work.** { *; }
-keep class androidx.room.** { *; }
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class * extends androidx.work.Worker { *; }
-keep class * extends androidx.work.ListenableWorker { *; }
-keep class * implements androidx.startup.Initializer { *; }
-keep class org.mother001.mothernative.** { *; }
# Vosk (offline Telugu) calls native code through JNA: keep both
-keep class com.sun.jna.** { *; }
-keep class * implements com.sun.jna.** { *; }
-keep class org.vosk.** { *; }
-dontwarn java.awt.**
