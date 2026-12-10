export default {
    patterns: {
        es: [
            {
                pattern: "^Are you sure you want to activate (.+) \\((.+)\\)\\?$",
                replacement: "¿Seguro que deseas activar a $1 ($2)?"
            },
            {
                pattern: "^Are you sure you want to deactivate (.+) \\((.+)\\)\\?$",
                replacement: "¿Seguro que deseas desactivar a $1 ($2)?"
            },
            {
                pattern: "^Unable to activate user\\.$",
                replacement: "No fue posible activar al usuario."
            },
            {
                pattern: "^Unable to deactivate user\\.$",
                replacement: "No fue posible desactivar al usuario."
            }
        ],
        zh: [
            {
                pattern: "^Are you sure you want to activate (.+) \\((.+)\\)\\?$",
                replacement: "确定要启用用户 $1（$2）吗？"
            },
            {
                pattern: "^Are you sure you want to deactivate (.+) \\((.+)\\)\\?$",
                replacement: "确定要停用用户 $1（$2）吗？"
            },
            {
                pattern: "^Unable to activate user\\.$",
                replacement: "无法启用用户。"
            },
            {
                pattern: "^Unable to deactivate user\\.$",
                replacement: "无法停用用户。"
            }
        ]
    },
    phrases: {
        es: {
            "Manage system users and their access roles.": "Administrar usuarios del sistema y sus roles de acceso.",
            "Create User": "Crear usuario",
            "Employee Number": "Número de empleado",
            "Name": "Nombre",
            "Role": "Rol",
            "Status": "Estado",
            "Loading users...": "Cargando usuarios...",
            "Full Name": "Nombre completo",
            "Select a role": "Seleccionar un rol",
            "Temporary Password": "Contraseña temporal",
            "Cancel": "Cancelar",
            "User Name": "Nombre de usuario",
            "Employee Number · Role": "Número de empleado · Rol",
            "Edit User": "Editar usuario",
            "Modify name and role.": "Modificar nombre y rol.",
            "Reset Password": "Restablecer contraseña",
            "Assign a temporary password.": "Asignar una contraseña temporal.",
            "Deactivate User": "Desactivar usuario",
            "Block access without deleting the account.": "Bloquear el acceso sin eliminar la cuenta.",
            "Activate User": "Activar usuario",
            "Restore access to the account.": "Restaurar el acceso a la cuenta.",
            "Confirm Temporary Password": "Confirmar contraseña temporal",
            "Search users": "Buscar usuarios",
            "Unnamed User": "Usuario sin nombre",
            "No role": "Sin rol",
            "Please complete all required fields.": "Completa todos los campos obligatorios.",
            "Creating...": "Creando...",
            "Activating user...": "Activando usuario...",
            "Deactivating user...": "Desactivando usuario...",
            "Unable to update user.": "No fue posible actualizar el usuario.",
            "Unable to create user.": "No fue posible crear el usuario.",
            "Password must contain between 8 and 127 characters.": "La contraseña debe contener entre 8 y 127 caracteres.",
            "Passwords do not match.": "Las contraseñas no coinciden.",
            "Resetting...": "Restableciendo...",
            "Updating password...": "Actualizando contraseña...",
            "Unable to reset password.": "No fue posible restablecer la contraseña.",
            "Unable to reset password. Check your connection and try again.": "No fue posible restablecer la contraseña. Verifica tu conexión e inténtalo nuevamente.",
            "Password reset successfully. The user must change it at next login.": "Contraseña restablecida correctamente. El usuario deberá cambiarla en su próximo inicio de sesión.",
            "Unknown user...": "Usuario desconocido...",
            "Unknown role...": "Rol desconocido...",
            "(Inactive)": "(Inactivo)",
            "Are you sure you want to": "¿Seguro que deseas",
            "Search by employee number, name, role or status...": "Buscar por número de empleado, nombre, rol o estado...",
            "Unable to load users.": "No fue posible cargar los usuarios.",
            "Unable to load roles.": "No fue posible cargar los roles.",
            "No users found.": "No se encontraron usuarios.",
            "No users match your search.": "Ningún usuario coincide con la búsqueda.",
            "User updated successfully.": "Usuario actualizado correctamente.",
            "User created successfully.": "Usuario creado correctamente.",
            "Save Changes": "Guardar cambios",
            "The user will be required to change this password at the next login.": "El usuario deberá cambiar esta contraseña en su próximo inicio de sesión.",
            "Full name must be 150 characters or fewer.": "El nombre completo debe tener 150 caracteres o menos.",
            "Signing out...": "Cerrando sesión...",
            "Close": "Cerrar",
            "Search users": "Buscar usuarios"
        },
        en: {},
        zh: {
            "Manage system users and their access roles.": "管理系统用户及其访问角色。",
            "Create User": "创建用户",
            "Employee Number": "员工编号",
            "Name": "姓名",
            "Role": "角色",
            "Status": "状态",
            "Loading users...": "正在加载用户...",
            "Full Name": "姓名",
            "Select a role": "选择角色",
            "Temporary Password": "临时密码",
            "Cancel": "取消",
            "User Name": "用户名",
            "Employee Number · Role": "员工编号 · 角色",
            "Edit User": "编辑用户",
            "Modify name and role.": "修改姓名和角色。",
            "Reset Password": "重置密码",
            "Assign a temporary password.": "设置临时密码。",
            "Deactivate User": "停用用户",
            "Block access without deleting the account.": "阻止访问但不删除账户。",
            "Activate User": "启用用户",
            "Restore access to the account.": "恢复账户访问权限。",
            "Confirm Temporary Password": "确认临时密码",
            "Search users": "搜索用户",
            "Unnamed User": "未命名用户",
            "No role": "无角色",
            "Please complete all required fields.": "请填写所有必填字段。",
            "Creating...": "正在创建...",
            "Activating user...": "正在启用用户...",
            "Deactivating user...": "正在停用用户...",
            "Unable to update user.": "无法更新用户。",
            "Unable to create user.": "无法创建用户。",
            "Password must contain between 8 and 127 characters.": "密码长度必须为 8 到 127 个字符。",
            "Passwords do not match.": "两次输入的密码不一致。",
            "Resetting...": "正在重置...",
            "Updating password...": "正在更新密码...",
            "Unable to reset password.": "无法重置密码。",
            "Unable to reset password. Check your connection and try again.": "无法重置密码。请检查网络连接并重试。",
            "Password reset successfully. The user must change it at next login.": "密码重置成功。用户下次登录时必须更改密码。",
            "Unknown user...": "未知用户...",
            "Unknown role...": "未知角色...",
            "(Inactive)": "（已停用）",
            "Search by employee number, name, role or status...": "按员工编号、姓名、角色或状态搜索...",
            "Unable to load users.": "无法加载用户。",
            "Unable to load roles.": "无法加载角色。",
            "No users found.": "未找到用户。",
            "No users match your search.": "没有符合搜索条件的用户。",
            "User updated successfully.": "用户更新成功。",
            "User created successfully.": "用户创建成功。",
            "Save Changes": "保存更改",
            "The user will be required to change this password at the next login.": "用户下次登录时必须更改此密码。",
            "Full name must be 150 characters or fewer.": "姓名不得超过 150 个字符。",
            "Signing out...": "正在退出...",
            "Close": "关闭"
        }
    }
};
