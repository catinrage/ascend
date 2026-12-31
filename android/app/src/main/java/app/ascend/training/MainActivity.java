package app.ascend.training;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AscendUpdaterPlugin.class);
        registerPlugin(AscendMcpPlugin.class);
        registerPlugin(AscendHabitWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
