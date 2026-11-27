@echo off
title Chay Tomcat 7 - Shorts Animation Studio
echo Dang khoi dong Apache Tomcat 7...
cd /d "%~dp0"
set JAVA_HOME=C:\Program Files\Java\jdk-17
"C:\Program Files\JetBrains\IntelliJ IDEA Community Edition 2025.2.6.2\plugins\maven\lib\maven3\bin\mvn.cmd" tomcat7:run
pause
