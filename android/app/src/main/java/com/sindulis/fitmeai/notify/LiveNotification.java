package com.sindulis.fitmeai.notify;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.sindulis.fitmeai.MainActivity;
import com.sindulis.fitmeai.R;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Nova Bar on Android: an ongoing notification for the running workout. The timer is drawn by the system
 * (chronometer), so it keeps counting with the screen off and the app in the background. Pause, Resume and Stop work
 * from the notification (LiveActionReceiver) and are reported to the app, which keeps the in-app Nova Bar in sync.
 * During a GPS workout the location service already shows a notification (id 28351); this one takes its place, so
 * there is only one.
 */
public final class LiveNotification {
    static final String KEY_STATE = "live_state";
    static final int WORKOUT_ID = 7101;
    static final int GPS_SERVICE_ID = 28351; // @capacitor-community/background-geolocation foreground service
    static final int DAILY_ID = 7102;

    private LiveNotification() {}

    static JSONObject state(Context ctx) {
        return ReminderActions.parse(ActionQueue.prefs(ctx).getString(KEY_STATE, null));
    }

    static void save(Context ctx, JSONObject s) {
        ActionQueue.prefs(ctx).edit().putString(KEY_STATE, s == null ? null : s.toString()).apply();
    }

    static String clock(long ms) {
        long s = Math.max(0, ms / 1000);
        long h = s / 3600, m = (s % 3600) / 60, sec = s % 60;
        return h > 0 ? String.format(Locale.US, "%d:%02d:%02d", h, m, sec) : String.format(Locale.US, "%d:%02d", m, sec);
    }

    /** Posts or refreshes the workout notification from its saved state. */
    static void render(Context ctx) {
        JSONObject s = state(ctx);
        if (s.length() == 0) return;
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);
        boolean paused = s.optBoolean("paused", false);
        boolean gps = s.optBoolean("gps", false);
        JSONObject labels = s.optJSONObject("labels");
        if (labels == null) labels = new JSONObject();
        long elapsed = paused ? s.optLong("elapsedMs", 0) : System.currentTimeMillis() - s.optLong("base", System.currentTimeMillis());
        String detail = s.optString("detail", "");
        String text = paused ? labels.optString("paused", "Paused") + " · " + clock(elapsed) + (detail.isEmpty() ? "" : " · " + detail) : detail;

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, Channels.LIVE)
            .setSmallIcon(R.drawable.ic_stat_fitme)
            .setColor(ctx.getColor(R.color.ic_launcher_background))
            .setContentTitle(s.optString("title", "FitMe"))
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(open(ctx))
            .setShowWhen(!paused)
            .setUsesChronometer(!paused)
            .setWhen(paused ? System.currentTimeMillis() : s.optLong("base", System.currentTimeMillis()));
        if (paused) b.addAction(0, labels.optString("resume", "Resume"), action(ctx, LiveActionReceiver.RESUME));
        else b.addAction(0, labels.optString("pause", "Pause"), action(ctx, LiveActionReceiver.PAUSE));
        b.addAction(0, labels.optString("stop", "Stop"), action(ctx, LiveActionReceiver.STOP));
        try {
            nm.notify(gps ? GPS_SERVICE_ID : WORKOUT_ID, b.build());
            if (gps) nm.cancel(WORKOUT_ID);
        } catch (SecurityException ignored) {
        }
    }

    static void clear(Context ctx) {
        JSONObject s = state(ctx);
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);
        nm.cancel(WORKOUT_ID);
        // The GPS service notification goes away when the app stops location tracking.
        save(ctx, null);
        if (s.optBoolean("gps", false)) nm.cancel(GPS_SERVICE_ID);
    }

    static void daily(Context ctx, String title, String text) {
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, Channels.LIVE)
            .setSmallIcon(R.drawable.ic_stat_fitme)
            .setColor(ctx.getColor(R.color.ic_launcher_background))
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(open(ctx));
        try {
            NotificationManagerCompat.from(ctx).notify(DAILY_ID, b.build());
        } catch (SecurityException ignored) {
        }
    }

    static void dailyClear(Context ctx) {
        NotificationManagerCompat.from(ctx).cancel(DAILY_ID);
    }

    /** Applies a button tap to the saved state (so the notification is right even before the app reacts). */
    static void apply(Context ctx, String action, long at) {
        JSONObject s = state(ctx);
        if (s.length() == 0) return;
        try {
            boolean paused = s.optBoolean("paused", false);
            if (LiveActionReceiver.PAUSE.equals(action) && !paused) {
                s.put("paused", true).put("elapsedMs", at - s.optLong("base", at));
            } else if (LiveActionReceiver.RESUME.equals(action) && paused) {
                s.put("paused", false).put("base", at - s.optLong("elapsedMs", 0));
            }
        } catch (JSONException ignored) {
        }
        save(ctx, s);
        if (LiveActionReceiver.STOP.equals(action)) {
            NotificationManagerCompat.from(ctx).cancel(WORKOUT_ID);
        } else render(ctx);
    }

    private static PendingIntent open(Context ctx) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setAction(Intent.ACTION_MAIN);
        i.addCategory(Intent.CATEGORY_LAUNCHER);
        i.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getActivity(ctx, 7100, i, flags);
    }

    private static PendingIntent action(Context ctx, String action) {
        Intent i = new Intent(ctx, LiveActionReceiver.class);
        i.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(ctx, action.hashCode(), i, flags);
    }
}
