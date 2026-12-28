package io.github.banananabob.sternstunden;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** Eine Mitteilung am Abend. Wer heute schon einen Moment festgehalten hat, bekommt keine. */
public class Erinnerung extends BroadcastReceiver {
    private static final String KLINGELN = "klingeln", KANAL = "abend";
    private static final String[] FRAGEN = {
        "Was war heute schön?", "Wer hat dich heute zum Lächeln gebracht?", "Welcher Augenblick gehörte heute nur dir?",
        "Was hat heute richtig gut geschmeckt?", "Worüber hast du heute gestaunt?", "Was ging heute leichter als gedacht?",
        "Was hast du heute draußen gesehen?"};

    static SharedPreferences daten(Context c) { return c.getSharedPreferences("erinnerung", Context.MODE_PRIVATE); }

    static void stellen(Context c) {
        int min = daten(c).getInt("min", -1);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, Erinnerung.class).setAction(KLINGELN),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (min < 0) { am.cancel(pi); return; }
        Calendar k = Calendar.getInstance();
        k.set(Calendar.HOUR_OF_DAY, min / 60); k.set(Calendar.MINUTE, min % 60); k.set(Calendar.SECOND, 0); k.set(Calendar.MILLISECOND, 0);
        if (k.getTimeInMillis() <= System.currentTimeMillis() + 5000) k.add(Calendar.DATE, 1);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, k.getTimeInMillis(), pi);
    }

    @Override public void onReceive(Context c, Intent i) {
        if (KLINGELN.equals(i.getAction())) zeigen(c);
        stellen(c);
    }

    private void zeigen(Context c) {
        String heute = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
        if (heute.equals(daten(c).getString("gemerkt", ""))) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(KANAL, "Erinnerung am Abend", NotificationManager.IMPORTANCE_DEFAULT));
            b = new Notification.Builder(c, KANAL);
        } else b = new Notification.Builder(c);
        Intent auf = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        nm.notify(1, b.setSmallIcon(R.drawable.stern).setColor(0xFFFFB89A)
            .setContentTitle(FRAGEN[Calendar.getInstance().get(Calendar.DAY_OF_YEAR) % FRAGEN.length])
            .setContentText("Ein Satz reicht. Ein Stern wartet schon.").setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, 2, auf, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
    }
}
