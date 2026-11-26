<!DOCTYPE html>
<html><body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
<div style="max-width: 560px; margin: 0 auto; padding: 24px;">
  <p style="font-size: 16px; font-weight: bold;">{{ title }}</p>
  {% if body %}<p>{{ body }}</p>{% endif %}
  {% if link %}<p><a href="{{ link }}" style="display: inline-block; padding: 10px 18px; background: #c96442; color: #fff; text-decoration: none; border-radius: 6px;">Buka</a></p>{% endif %}
  <p style="font-size: 12px; color: #999;">Notifikasi dari {{ app_name }}.</p>
</div>
</body></html>
