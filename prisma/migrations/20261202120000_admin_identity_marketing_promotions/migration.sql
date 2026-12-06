-- Admin & Identity: promotion permissions and the marketing_manager role,
-- agreed with Marketing on 2026-12-02 (fork issue #21). The test staff role
-- marketing_staff gets the same permissions, so staff-marketing@test.local can
-- manage promotions in the demo story. Data only, no schema change. Must match
-- src/features/admin-identity/types/shop-permission.ts.

INSERT INTO "permission" ("id") VALUES
    ('promotions:read'),
    ('promotions:write')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "role" ("id", "description") VALUES
    ('marketing_manager', 'Marketing staff: promotions')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "role_permission" ("roleId", "permissionId") VALUES
    ('marketing_manager', 'promotions:read'),
    ('marketing_manager', 'promotions:write'),
    ('marketing_staff', 'promotions:read'),
    ('marketing_staff', 'promotions:write')
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
