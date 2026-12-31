package app.ascend.training;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;

@CapacitorPlugin(name = "AscendHabitWidget")
public class AscendHabitWidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        try {
            HabitWidgetProvider.save(getContext(),
                call.getBoolean("privateMode", true) ? null : call.getObject("days"));
            call.resolve();
        } catch (IOException e) {
            call.reject("Could not save widget data", e);
        }
    }

    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        boolean requested = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && manager.isRequestPinAppWidgetSupported()
            && manager.requestPinAppWidget(
                new ComponentName(getContext(), HabitWidgetProvider.class), null, null);
        JSObject result = new JSObject();
        result.put("requested", requested);
        call.resolve(result);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (!HabitWidgetProvider.OPEN.equals(intent.getAction())) return;
        JSObject target = new JSObject();
        String id = intent.getStringExtra("habitId");
        if (id != null && id.length() <= 64) target.put("id", id);
        // BridgeActivity also forwards the initial intent. Wait for unlock and app mount.
        notifyListeners("openHabits", target, true);
    }
}
