class CfgPatches
{
    class DSGAdmin
    {
        units[] = {};
        weapons[] = {};
        requiredVersion = 0.1;
        requiredAddons[] = {"DZ_Data"};
    };
};

class CfgMods
{
    class DSGAdmin
    {
        type = "mod";
        dependencies[] = {"Mission"};
        class defs
        {
            class missionScriptModule
            {
                value = "";
                files[] = {"dsgadmin/scripts/5_mission"};
            };
        };
    };
};
