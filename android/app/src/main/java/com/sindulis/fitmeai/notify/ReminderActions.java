package com.sindulis.fitmeai.notify;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.sindulis.fitmeai.MainActivity;
import com.sindulis.fitmeai.R;
import java.util.Iterator;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Buttons on reminders that work without opening the app: "Add 250 ml" and "Snooze 30 min" on water reminders and
 * "Done" on planner tasks. Reminders are scheduled with @capacitor/local-notifications, whose buttons start
 * MainActivity with these extras; MainActivity hands them here first, the tap is queued (ActionQueue) and the app
 * goes straight back to the background.
 */
public final class ReminderActions {
    // Extras written by @capacitor/local-notifications (LocalNotificationManager.buildIntent).
    static final String KEY_ID = "LocalNotificationId";
    static final String KEY_ACTION = "LocalNotificationUserAction";
    static final String KEY_OBJECT = "LocalNotficationObject";

    public static final String WATER_ADD = "water_add";
    public static final String WATER_SNOOZE = "water_snooze";
    public static final String PLANNER_DONE = "planner_done";

    private ReminderActions() {}

    /** True when the intent was a background button tap that has been handled (the caller moves the app back). */
    public static boolean handle(Activity activity, Intent intent) {
        if (intent == null) return false;
        String action = intent.getStringExtra(KEY_ACTION);
        if (!WATER_ADD.equals(action) && !WATER_SNOOZE.equals(action) && !PLANNER_DONE.equals(action)) return false;
        int id = intent.getIntExtra(KEY_ID, Integer.MIN_VALUE);
        JSONObject source = parse(intent.getStringExtra(KEY_OBJECT));
        JSONObject extra = source.optJSONObject("extra");
        if (extra == null) extra = new JSONObject();
        Context ctx = activity.getApplicationContext();
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);

        try {
            JSONObject queued = new JSONObject().put("type", action).put("at", System.currentTimeMillis());
            if (WATER_ADD.equals(action)) {
                queued.put("ml", extra.optInt("ml", 250));
                ActionQueue.add(ctx, queued);
                // Replace the reminder with a short, silent confirmation.
                String done = extra.optString("doneText", "");
                if (id != Integer.MIN_VALUE && !done.isEmpty() && nm.areNotificationsEnabled()) {
                    NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, Channels.REMINDERS)
                        .setSmallIcon(R.drawable.ic_stat_fitme)
                        .setColor(ctx.getColor(R.color.ic_launcher_background))
                        .setContentTitle(done)
                        .setSilent(true)
                        .setAutoCancel(true)
                        .setTimeoutAfter(5000);
                    try {
                        nm.notify(id, b.build());
                    } catch (SecurityException ignored) {
                    }
                } else if (id != Integer.MIN_VALUE) nm.cancel(id);
            } else if (PLANNER_DONE.equals(action)) {
                queued.put("scheduleId", extra.optString("scheduleId", ""));
                ActionQueue.add(ctx, queued);
                if (id != Integer.MIN_VALUE) nm.cancel(id);
            } else {
                if (id != Integer.MIN_VALUE) nm.cancel(id);
                snooze(ctx, id, source, 30);
            }
        } catch (JSONException ignored) {
        }
        // Capacitor must not report this tap to JavaScript a second time.
        intent.removeExtra(KEY_ID);
        intent.removeExtra(KEY_ACTION);
        intent.removeExtra(KEY_OBJECT);
        return true;
    }

    static JSONObject parse(String s) {
        try {
            return s == null ? new JSONObject() : new JSONObject(s);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    /** Shows the same reminder again after `minutes` (inexact alarm, allowed while the phone is idle). */
    static void snooze(Context ctx, int id, JSONObject source, int minutes) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent i = new Intent(ctx, SnoozeReceiver.class);
        i.putExtra(KEY_ID, id);
        i.putExtra(KEY_OBJECT, source.toString());
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, id ^ 0x5a5a, i, flags);
        long at = System.currentTimeMillis() + minutes * 60_000L;
        if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        else am.set(AlarmManager.RTC_WAKEUP, at, pi);
    }

    /** Rebuilds a reminder from its stored JSON, with buttons that come back to handle(). */
    static void show(Context ctx, int id, JSONObject source) {
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);
        if (!nm.areNotificationsEnabled()) return;
        JSONObject extra = source.optJSONObject("extra");
        if (extra == null) extra = new JSONObject();
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, source.optString("channelId", Channels.REMINDERS))
            .setSmallIcon(R.drawable.ic_stat_fitme)
            .setColor(ctx.getColor(R.color.ic_launcher_background))
            .setContentTitle(source.optString("title", "FitMe"))
            .setContentText(source.optString("body", ""))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(source.optString("body", "")))
            .setAutoCancel(true)
            .setContentIntent(activityIntent(ctx, id, "tap", source));
        JSONObject labels = extra.optJSONObject("actionLabels");
        if (labels != null) {
            Iterator<String> keys = labels.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                b.addAction(0, labels.optString(k), activityIntent(ctx, id + k.hashCode(), k, source));
            }
        }
        try {
            nm.notify(id, b.build());
        } catch (SecurityException ignored) {
        }
    }

    private static PendingIntent activityIntent(Context ctx, int requestCode, String action, JSONObject source) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setAction(Intent.ACTION_MAIN);
        i.addCategory(Intent.CATEGORY_LAUNCHER);
        i.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        i.putExtra(KEY_ID, source.optInt("id", requestCode));
        i.putExtra(KEY_ACTION, action);
        i.putExtra(KEY_OBJECT, source.toString());
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getActivity(ctx, requestCode, i, flags);
    }
}
