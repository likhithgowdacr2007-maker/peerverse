# PeerVerse website (Java only)

Needs JDK 17+ and Maven. In the folder with pom.xml:

    mvn compile exec:java

Open http://localhost:8080. Register two accounts (use a normal and a private window) to test matching, requests and chat.

## MySQL instead of the built-in H2 database
Create the database (`CREATE DATABASE peerlearn_db;`), then set DB_URL=jdbc:mysql://localhost:3306/peerlearn_db, DB_USER and DB_PASSWORD. Tables are created automatically.

## Old desktop app
    mvn compile exec:java -Dmain.class=com.peerlearn.Main

## OOP concepts for your viva
- Abstraction: abstract class Member
- Inheritance: Junior, Senior, Lecturer extend Member
- Polymorphism: badge() is overridden in each
- Encapsulation: private fields in Member and Db

## Sessions and QR
Open Sessions, create one with your Google Meet link, and show the QR code. A student scans it, logs in, taps "Book my slot" and gets a slot number and the Join button.
The phone and laptop must be on the same Wi-Fi, and the firewall must allow Java. If the QR address is wrong, set BASE_URL=http://YOUR-LAPTOP-IP:8080
