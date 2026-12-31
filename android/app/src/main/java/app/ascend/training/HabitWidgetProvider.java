package app.ascend.training;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public class HabitWidgetProvider extends AppWidgetProvider {
    static final String OPEN = "app.ascend.training.OPEN_HABITS";

    private static AtomicFile cache(Context context) {
        return new AtomicFile(new File(context.getNoBackupFilesDir(), "habit-widget.json"));
    }

    // Only the app writes check-ins. The launcher gets a small read-only view of the data.
    static synchronized void save(Context context, JSONObject days) throws IOException {
        AtomicFile file = cache(context);
        if (days == null) {
            file.delete();
        } else {
            FileOutputStream out = file.startWrite();
            try {
                out.write(days.toString().getBytes(StandardCharsets.UTF_8));
                file.finishWrite(out);
            } catch (IOException e) {
                file.failWrite(out);
                throw e;
            }
        }
        refresh(context);
    }

    private static synchronized JSONObject read(Context context) {
        try {
            return new JSONObject(new String(cache(context).readFully(), StandardCharsets.UTF_8));
        } catch (IOException | JSONException e) {
            return null;
        }
    }

    private static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, HabitWidgetProvider.class));
        if (ids.length > 0) new HabitWidgetProvider().onUpdate(context, manager, ids);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_DATE_CHANGED.equals(intent.getAction())
            || Intent.ACTION_TIMEZONE_CHANGED.equals(intent.getAction())) {
            refresh(context);
        } else {
            super.onReceive(context, intent);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        onUpdate(context, manager, new int[] { id });
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        JSONObject days = read(context);
        Date now = new Date();
        String key = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now);
        JSONObject day = days == null ? null : days.optJSONObject(key);
        for (int id : ids) {
            Bundle options = manager.getAppWidgetOptions(id);
            boolean landscape = context.getResources().getConfiguration().orientation
                == Configuration.ORIENTATION_LANDSCAPE;
            int height = options.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
                : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 150);
            RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.habit_widget);
            view.setOnClickPendingIntent(R.id.widget_root, open(context, null, 0));
            view.setTextViewText(R.id.widget_date, new SimpleDateFormat("MMM d", Locale.getDefault()).format(now));
            view.removeAllViews(R.id.widget_rows);
            int total = day == null ? 0 : day.optInt("total");
            JSONArray rows = day == null ? null : day.optJSONArray("rows");
            if (total == 0 || rows == null) {
                int message = days == null ? R.string.widget_private
                    : day == null ? R.string.widget_open : R.string.widget_empty;
                view.setTextViewText(R.id.widget_message, context.getString(message));
                view.setViewVisibility(R.id.widget_progress, View.GONE);
                view.setViewVisibility(R.id.widget_count, View.GONE);
            } else {
                int done = day.optInt("done");
                view.setTextViewText(R.id.widget_count, context.getString(R.string.widget_progress, done, total));
                view.setProgressBar(R.id.widget_progress, total, done, false);
                view.setViewVisibility(R.id.widget_message, View.GONE);
                int limit = Math.min(3, Math.max(1, (height - 66) / 40));
                for (int i = 0; i < Math.min(limit, rows.length()); i++) {
                    JSONObject row = rows.optJSONObject(i);
                    if (row != null) view.addView(R.id.widget_rows, habitRow(context, row, i + 1));
                }
            }
            manager.updateAppWidget(id, view);
        }
    }

    private RemoteViews habitRow(Context context, JSONObject row, int index) {
        RemoteViews item = new RemoteViews(context.getPackageName(), R.layout.habit_widget_row);
        boolean done = row.optBoolean("done");
        boolean slip = row.optBoolean("slip");
        int streak = row.optInt("streak");
        int state = slip ? R.string.widget_slip : !done ? R.string.widget_check_in
            : row.optBoolean("avoid") ? R.string.widget_clear : R.string.widget_done;
        item.setTextViewText(R.id.widget_habit, row.optString("name"));
        item.setTextViewText(R.id.widget_status, context.getString(state));
        item.setTextColor(R.id.widget_status, Color.parseColor(slip ? "#FBC76F" : "#51E2AD"));
        if (streak > 0) {
            item.setTextViewText(R.id.widget_streak, context.getString(R.string.widget_streak, streak));
            item.setViewVisibility(R.id.widget_streak, View.VISIBLE);
        }
        item.setOnClickPendingIntent(R.id.widget_row, open(context, row.optString("id"), index));
        return item;
    }

    private PendingIntent open(Context context, String habitId, int index) {
        Intent intent = new Intent(context, MainActivity.class).setAction(OPEN)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (habitId != null) intent.putExtra("habitId", habitId);
        return PendingIntent.getActivity(context, index, intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
