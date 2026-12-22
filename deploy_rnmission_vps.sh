#!/bin/bash
set -e

echo "=== 1. Deploying Backend (with rnmission.in CORS origins) ==="
systemctl stop imserp-api
tar -xzf /tmp/backend_deploy.tar.gz -C /var/www/imserp-api
chown -R www-data:www-data /var/www/imserp-api
rm -f /tmp/backend_deploy.tar.gz
systemctl start imserp-api
systemctl status imserp-api --no-pager -l | head -n 12

echo "=== 2. Checking systemd CORS override (if any) ==="
grep -i "Cors" /etc/systemd/system/imserp-api.service || echo "No CORS override in systemd unit (uses appsettings.Production.json)."

echo "=== 3. Seeding Roles, RolePermissions & Staff Users (DRONA -> RNM) ==="
SQLCMD_BIN=$(command -v sqlcmd || ls /opt/mssql-tools*/bin/sqlcmd 2>/dev/null | head -n 1 || true)
if [ -z "$SQLCMD_BIN" ]; then
    echo "ERROR: sqlcmd not found on VPS!"
    exit 1
fi
EXTRA_FLAG=""
if echo "$SQLCMD_BIN" | grep -q "tools18"; then
    EXTRA_FLAG="-C"
fi
"$SQLCMD_BIN" -S localhost -U sa -P 'Pappu.Singh@123' -d IMSERP $EXTRA_FLAG -i /tmp/seed_rnm_from_drona_roles_users.sql
rm -f /tmp/seed_rnm_from_drona_roles_users.sql

echo "=== 4. Configuring Nginx for rnmission.in & www.rnmission.in ==="
mv /tmp/rnmission.nginx.conf /etc/nginx/sites-available/rnmission.in
ln -sf /etc/nginx/sites-available/rnmission.in /etc/nginx/sites-enabled/rnmission.in
nginx -t
systemctl reload nginx

echo "=== 5. Issuing Free Let's Encrypt HTTPS SSL Certificate ==="
certbot --nginx -d rnmission.in -d www.rnmission.in --non-interactive --agree-tos --redirect -m admin@rnmission.in

rm -f /tmp/deploy_rnmission_vps.sh
echo "=== DONE! RN Mission Public School (https://www.rnmission.in) is LIVE ==="
