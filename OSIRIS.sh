#!/data/data/com.termux/files/usr/bin/bash

# OSIRIS - Ultimate Ethical Security Toolkit (Rootless Edition)
# Author: MR. M
# Version: 4.0
# GitHub: https://github.com/MR-M-OSIRIS/OSIRIS

# Цветовые коды
RED='\033[1;31m'
GREEN='\033[1;32m'
YELLOW='\033[1;33m'
BLUE='\033[1;34m'
CYAN='\033[1;36m'
PURPLE='\033[1;35m'
NC='\033[0m'

# Конфигурация
INSTALL_DIR="$HOME/osiris-tools"
TOOLS_DIR="$INSTALL_DIR/tools"
BIN_DIR="$INSTALL_DIR/bin"
CONFIG_DIR="$INSTALL_DIR/config"
LOG_DIR="$INSTALL_DIR/logs"
RESOURCES_DIR="$INSTALL_DIR/resources"

# Создание директорий
mkdir -p $TOOLS_DIR $BIN_DIR $CONFIG_DIR $LOG_DIR $RESOURCES_DIR

# Главное меню
function main_menu() {
    clear
    echo -e "${PURPLE}"
    echo "   ___  ____  ___ ___ __  __ "
    echo "  / _ \/ ___|/ _ \_ _|  \/  |"
    echo " | | | \___ \ (_) | || |\/| |"
    echo " | |_| |___) \__, | || |  | |"
    echo "  \___/|____/  /_/___|_|  |_|"
    echo -e "${NC}"
    echo -e "${CYAN}  Ultimate Security Toolkit v4.0 (No Root)${NC}"
    echo -e "${YELLOW}          Author: MR. M${NC}"
    echo -e "${GREEN}══════════════════════════════════════════════${NC}"
    echo -e "${BLUE}1. Информационная разведка (OSINT)"
    echo -e "2. Сканирование сети"
    echo -e "3. Веб-анализ и уязвимости"
    echo -e "4. Тестирование паролей"
    echo -e "5. Социальная инженерия"
    echo -e "6. Криптография"
    echo -e "7. Установка инструментов"
    echo -e "8. Юридическое соглашение"
    echo -e "9. Обновление OSIRIS"
    echo -e "10. Управление ресурсами"
    echo -e "0. Выход${NC}"
    echo -e "${GREEN}══════════════════════════════════════════════${NC}"
    read -p "Выберите опцию: " choice

    case $choice in
        1) osint_menu ;;
        2) network_menu ;;
        3) web_menu ;;
        4) password_menu ;;
        5) social_menu ;;
        6) crypto_menu ;;
        7) install_menu ;;
        8) show_agreement ;;
        9) update_osiris ;;
        10) resource_menu ;;
        0) exit 0 ;;
        *) echo -e "${RED}Неверный выбор!${NC}"; sleep 1; main_menu ;;
    esac
}

# Меню OSINT
function osint_menu() {
    clear
    echo -e "${CYAN}╔════════════════════════════════╗"
    echo -e "║        ${YELLOW}ИНФОРМАЦИОННАЯ РАЗВЕДКА${CYAN}       ║"
    echo -e "╚════════════════════════════════╝${NC}"
    echo -e "${GREEN}1. WHOIS поиск"
    echo -e "2. DNS анализ"
    echo -e "3. Поиск поддоменов (Sublist3r)"
    echo -e "4. Сбор информации (theHarvester)"
    echo -e "5. Поиск аккаунтов (Sherlock)"
    echo -e "6. Поиск утечек (Holehe)"
    echo -e "7. Разведка номеров (PhoneInfoga)"
    echo -e "8. История URL (Waybackurls)"
    echo -e "9. Поиск в Shodan"
    echo -e "10. Картирование сети (Amass)"
    echo -e "11. Визуальная разведка (Witness)"
    echo -e "12. Поиск секретов (GitLeaks)"
    echo -e "13. Назад${NC}"
    read -p "Выбор: " choice
    
    case $choice in
        1) run_tool "whois" ;;
        2) run_tool "dnsanalysis" ;;
        3) run_tool "sublist3r" ;;
        4) run_tool "theharvester" ;;
        5) run_tool "sherlock" ;;
        6) run_tool "holehe" ;;
        7) run_tool "phoneinfoga" ;;
        8) run_tool "waybackurls" ;;
        9) run_tool "shodan" ;;
        10) run_tool "amass" ;;
        11) run_tool "witness" ;;
        12) run_tool "gitleaks" ;;
        13) main_menu ;;
        *) echo -e "${RED}Неверный выбор!${NC}"; sleep 1; osint_menu ;;
    esac
}

# Меню сканирования сети
function network_menu() {
    clear
    echo -e "${CYAN}╔════════════════════════════════╗"
    echo -e "║         ${YELLOW}СЕТЕВОЕ СКАНИРОВАНИЕ${CYAN}        ║"
    echo -e "╚════════════════════════════════╝${NC}"
    echo -e "${GREEN}1. Быстрое сканирование (Nmap)"
    echo -e "2. Проверка уязвимостей (Nmap)"
    echo -e "3. Молниеносное сканирование (RustScan)"
    echo -e "4. Анализ SSL (TestSSL)"
    echo -e "5. Обход WAF (Wafw00f)"
    echo -e "6. Обход Cloudflare (Cloudfail)"
    echo -e "7. Сканирование сервисов (Naabu)"
    echo -e "8. Мониторинг сети (Pulsar)"
    echo -e "9. Назад${NC}"
    read -p "Выбор: " choice
    
    case $choice in
        1) run_tool "nmap_quick" ;;
        2) run_tool "nmap_vuln" ;;
        3) run_tool "rustscan" ;;
        4) run_tool "testssl" ;;
        5) run_tool "wafw00f" ;;
        6) run_tool "cloudfail" ;;
        7) run_tool "naabu" ;;
        8) run_tool "pulsar" ;;
        9) main_menu ;;
        *) echo -e "${RED}Неверный выбор!${NC}"; sleep 1; network_menu ;;
    esac
}

# Меню веб-анализа
function web_menu() {
    clear
    echo -e "${CYAN}╔════════════════════════════════╗"
    echo -e "║         ${YELLOW}ВЕБ-АНАЛИЗ${CYAN}               ║"
    echo -e "╚════════════════════════════════╝${NC}"
    echo -e "${GREEN}1. Поиск директорий (FFuF)"
    echo -e "2. SQL инъекции (SQLmap)"
    echo -e "3. XSS сканирование (XSStrike)"
    echo -e "4. Сканер WordPress (WPScan)"
    echo -e "5. Автоматический аудит (Nuclei)"
    echo -e "6. Командная инъекция (Commix)"
    echo -e "7. Фаззинг параметров (Arjun)"
    echo -e "8. Анализ CMS (CMSeek)"
    echo -e "9. Сканер JavaScript (LinkFinder)"
    echo -e "10. Назад${NC}"
    read -p "Выбор: " choice
    
    case $choice in
        1) run_tool "ffuf" ;;
        2) run_tool "sqlmap" ;;
        3) run_tool "xsstrike" ;;
        4) run_tool "wpscan" ;;
        5) run_tool "nuclei" ;;
        6) run_tool "commix" ;;
        7) run_tool "arjun" ;;
        8) run_tool "cmseek" ;;
        9) run_tool "linkfinder" ;;
        10) main_menu ;;
        *) echo -e "${RED}Неверный выбор!${NC}"; sleep 1; web_menu ;;
    esac
}

# Меню управления ресурсами
function resource_menu() {
    clear
    echo -e "${CYAN}╔════════════════════════════════╗"
    echo -e "║       ${YELLOW}УПРАВЛЕНИЕ РЕСУРСАМИ${CYAN}       ║"
    echo -e "╚════════════════════════════════╝${NC}"
    echo -e "${GREEN}1. Управление словарями"
    echo -e "2. Управление конфигами"
    echo -e "3. Просмотр логов"
    echo -e "4. Очистка кэша"
    echo -e "5. Проверка места"
    echo -e "6. Назад${NC}"
    read -p "Выбор: " choice
    
    case $choice in
        1) manage_wordlists ;;
        2) manage_configs ;;
        3) view_logs ;;
        4) clear_cache ;;
        5) check_space ;;
        6) main_menu ;;
        *) echo -e "${RED}Неверный выбор!${NC}"; sleep 1; resource_menu ;;
    esac
}

# Установка инструментов без root
function install_tools() {
    check_consent
    echo -e "${GREEN}[*] Начало установки инструментов...${NC}"
    
    # Установка системных зависимостей
    echo -e "${CYAN}[*] Установка системных зависимостей...${NC}"
    pkg update -y
    pkg install -y python python2 nodejs ruby perl php git wget curl clang make 
    pkg install -y libxml2 libxslt libffi openssl readline ncurses zlib binutils
    pip install --upgrade pip wheel
    
    # Установка основных утилит
    echo -e "${CYAN}[*] Установка основных утилит...${NC}"
    pkg install -y nmap hydra whois dnsutils netcat-openbsd tcpdump sqlmap
    pkg install -y ffuf nuclei testssl.sh
    
    # Установка Python инструментов
    echo -e "${CYAN}[*] Установка Python инструментов...${NC}"
    pip install --upgrade shodan censys requests beautifulsoup4 lxml html5lib
    pip install selenium pyOpenSSL cryptography paramiko scapy
    
    # Установка инструментов из GitHub
    echo -e "${CYAN}[*] Установка инструментов из GitHub...${NC}"
    
    # Список инструментов для установки
    declare -A tools=(
        ["sherlock"]="https://github.com/sherlock-project/sherlock"
        ["holehe"]="https://github.com/megadose/holehe"
        ["phoneinfoga"]="https://github.com/sundowndev/phoneinfoga"
        ["amass"]="https://github.com/owasp-amass/amass"
        ["witness"]="https://github.com/byt3bl33d3r/WitnessMe"
        ["gitleaks"]="https://github.com/zricethezav/gitleaks"
        ["sublist3r"]="https://github.com/aboul3la/Sublist3r"
        ["theharvester"]="https://github.com/laramies/theHarvester"
        ["waybackurls"]="https://github.com/tomnomnom/waybackurls"
        ["wafw00f"]="https://github.com/EnableSecurity/wafw00f"
        ["cloudfail"]="https://github.com/m0rtem/CloudFail"
        ["naabu"]="https://github.com/projectdiscovery/naabu"
        ["pulsar"]="https://github.com/kevthehermit/Pulsar"
        ["ffuf"]="https://github.com/ffuf/ffuf"
        ["sqlmap"]="https://github.com/sqlmapproject/sqlmap"
        ["xsstrike"]="https://github.com/s0md3v/XSStrike"
        ["wpscan"]="https://github.com/wpscanteam/wpscan"
        ["nuclei"]="https://github.com/projectdiscovery/nuclei"
        ["commix"]="https://github.com/commixproject/commix"
        ["arjun"]="https://github.com/s0md3v/Arjun"
        ["cmseek"]="https://github.com/Tuhinshubhra/CMSeeK"
        ["linkfinder"]="https://github.com/GerbenJavado/LinkFinder"
        ["rustscan"]="https://github.com/RustScan/RustScan"
    )
    
    # Установка
    for tool in "${!tools[@]}"; do
        echo -e "${YELLOW}[*] Установка $tool...${NC}"
        git clone --depth 1 ${tools[$tool]} $TOOLS_DIR/$tool
        cd $TOOLS_DIR/$tool
        
        # Установка зависимостей
        if [ -f "requirements.txt" ]; then
            pip install -r requirements.txt
        fi
        
        # Создание симлинков
        if [ -f "$tool.py" ]; then
            ln -sf $TOOLS_DIR/$tool/$tool.py $BIN_DIR/$tool
            chmod +x $BIN_DIR/$tool
        elif [ -f "$tool" ]; then
            ln -sf $TOOLS_DIR/$tool/$tool $BIN_DIR/$tool
            chmod +x $BIN_DIR/$tool
        fi
        
        cd $INSTALL_DIR
    done
    
    # Установка RustScan отдельно
    echo -e "${YELLOW}[*] Установка RustScan...${NC}"
    wget https://github.com/RustScan/RustScan/releases/latest/download/rustscan_arm64.deb -O $TOOLS_DIR/rustscan.deb
    dpkg -x $TOOLS_DIR/rustscan.deb $TOOLS_DIR/rustscan
    ln -sf $TOOLS_DIR/rustscan/usr/bin/rustscan $BIN_DIR/rustscan
    
    # Скачивание ресурсов
    echo -e "${CYAN}[*] Скачивание ресурсов...${NC}"
    git clone https://github.com/danielmiessler/SecLists $RESOURCES_DIR/SecLists
    wget https://raw.githubusercontent.com/drwetter/testssl.sh/master/etc/bad-protocols.txt -P $RESOURCES_DIR
    
    # Добавление в PATH
    echo 'export PATH=$PATH:'$BIN_DIR >> $HOME/.bashrc
    echo 'export OSIRIS_ROOT='$INSTALL_DIR >> $HOME/.bashrc
    source $HOME/.bashrc
    
    echo -e "${GREEN}[+] Все инструменты установлены!${NC}"
    echo -e "${YELLOW}Перезапустите Termux для применения изменений PATH${NC}"
    read -p "Нажмите Enter для возврата..."
    main_menu
}

# Запуск инструмента
function run_tool() {
    tool=$1
    check_consent
    
    case $tool in
        whois)
            read -p "Введите домен/IP: " target
            whois $target | tee $LOG_DIR/whois_$target.log
            ;;
            
        dnsanalysis)
            read -p "Введите домен: " domain
            echo -e "${GREEN}[*] Запуск DNS анализа...${NC}"
            dig ANY $domain +noall +answer
            dig A $domain +short
            dig MX $domain +short
            dig NS $domain +short
            dig TXT $domain +short
            ;;
            
        sherlock)
            read -p "Введите имя пользователя: " username
            python $TOOLS_DIR/sherlock/sherlock.py $username
            ;;
            
        holehe)
            read -p "Введите email: " email
            python $TOOLS_DIR/holehe/holehe $email
            ;;
            
        rustscan)
            read -p "Введите цель: " target
            $BIN_DIR/rustscan -a $target --ulimit 5000
            ;;
            
        ffuf)
            read -p "Введите URL: " url
            read -p "Введите путь к словарю (default: $RESOURCES_DIR/SecLists/Discovery/Web-Content/common.txt): " wordlist
            [ -z "$wordlist" ] && wordlist="$RESOURCES_DIR/SecLists/Discovery/Web-Content/common.txt"
            $BIN_DIR/ffuf -w $wordlist -u $url/FUZZ
            ;;
            
        sqlmap)
            read -p "Введите URL: " url
            python $TOOLS_DIR/sqlmap/sqlmap.py -u $url --batch
            ;;
            
        nuclei)
            read -p "Введите цель: " target
            $BIN_DIR/nuclei -u $target -t $TOOLS_DIR/nuclei-templates
            ;;
            
        *)
            echo -e "${RED}Инструмент еще не настроен${NC}"
            ;;
    esac
    
    read -p "Нажмите Enter для продолжения..."
    return_to_menu
}

# Проверка согласия
function check_consent() {
    echo -e "${RED}╔════════════════ ПРАВОВОЕ СОГЛАШЕНИЕ ════════════════╗${NC}"
    echo -e "${YELLOW}1. Используйте инструменты только в законных целях"
    echo -e "2. Требуется явное разрешение владельца системы"
    echo -e "3. Запрещено использование для незаконной деятельности"
    echo -e "4. Вы несете полную ответственность за свои действия${NC}"
    echo -e "${RED}╚═════════════════════════════════════════════════════╝${NC}"
    read -p "Принимаете условия? (y/N): " consent
    if [[ "$consent" != "y" ]]; then
        echo -e "${RED}[!] Доступ запрещен!${NC}"
        exit 1
    fi
}

# Обновление OSIRIS
function update_osiris() {
    echo -e "${GREEN}[*] Обновление OSIRIS...${NC}"
    cd $INSTALL_DIR
    git pull origin master
    echo -e "${GREEN}[+] OSIRIS успешно обновлен!${NC}"
    read -p "Нажмите Enter для запуска новой версии..."
    $0
    exit
}

# Управление словарями
function manage_wordlists() {
    echo -e "${GREEN}[*] Доступные словари:${NC}"
    ls $RESOURCES_DIR/SecLists
    
    echo -e "\n${CYAN}1. Добавить словарь"
    echo -e "2. Удалить словарь"
    echo -e "3. Поиск по словарям"
    echo -e "4. Назад${NC}"
    read -p "Выбор: " choice
    
    case $choice in
        1)
            read -p "Введите URL словаря: " url
            wget $url -P $RESOURCES_DIR/SecLists
            ;;
        2)
            read -p "Введите имя словаря: " wordlist
            rm $RESOURCES_DIR/SecLists/$wordlist
            ;;
        3)
            read -p "Введите ключевое слово: " keyword
            grep -r $keyword $RESOURCES_DIR/SecLists
            ;;
        4)
            resource_menu
            ;;
    esac
}

# Запуск
if [ ! -d "$INSTALL_DIR" ]; then
    mkdir -p $INSTALL_DIR
fi

cd $INSTALL_DIR
check_consent
main_menu
