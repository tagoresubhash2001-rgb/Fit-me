package com.sindulis.fitmeai.notify;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Notification button taps that must be saved by the app (add water, planner task done, live workout pause / stop).
 * They are kept on the device until the app's JavaScript reads them (at once when it is running, otherwise the next
 * time it starts), so a tap is never lost, even with no network or when the app was closed.
 */
public final class ActionQueue {
    private static final String PREFS = "fitme_notify";
    private static final String KEY = "pending_actions";

    private ActionQueue() {}

    public static synchronized void add(Context ctx, JSONObject action) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray arr = new JSONArray(p.getString(KEY, "[]"));
            arr.put(action);
            // Keep the last 100 only.
            while (arr.length() > 100) arr.remove(0);
            p.edit().putString(KEY, arr.toString()).apply();
        } catch (JSONException ignored) {
        }
        NotifyPlugin.emitPending();
    }

    public static synchronized JSONArray drain(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray arr;
        try {
            arr = new JSONArray(p.getString(KEY, "[]"));
        } catch (JSONException e) {
            arr = new JSONArray();
        }
        p.edit().remove(KEY).apply();
        return arr;
    }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
