package com.sindulis.fitmeai.notify;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONException;
import org.json.JSONObject;

/** Pause / Resume / Stop on the live workout notification. */
public class LiveActionReceiver extends BroadcastReceiver {
    public static final String PAUSE = "com.sindulis.fitmeai.live.PAUSE";
    public static final String RESUME = "com.sindulis.fitmeai.live.RESUME";
    public static final String STOP = "com.sindulis.fitmeai.live.STOP";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent.getAction();
        if (a == null) return;
        long at = System.currentTimeMillis();
        LiveNotification.apply(ctx, a, at);
        String type = PAUSE.equals(a) ? "live_pause" : RESUME.equals(a) ? "live_resume" : STOP.equals(a) ? "live_stop" : null;
        if (type == null) return;
        try {
            ActionQueue.add(ctx, new JSONObject().put("type", type).put("at", at));
        } catch (JSONException ignored) {
        }
    }
}
